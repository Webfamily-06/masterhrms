"use client";

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

const SAMPLE_QUESTIONS = [
  "Who is at high flight risk right now?",
  "What is our DEI gender diversity breakdown?",
  "What is our monthly payroll CTC burn?",
  "How many employees are present today?",
  "What is our current company eNPS?",
];

export default function HrPeopleAnalyticsAiPage() {
  const { formatCurrency } = useWorkspaceSettings();
  const [question, setQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<{ question: string; intent: string; answer: string } | null>(null);

  const { data: resData, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-people-analytics-ai"],
    queryFn: async () => {
      const res: any = await api.get("/hr/people-analytics-ai/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const metrics = resData?.metrics || {
    activeHeadcount: 0,
    femalePct: 0,
    malePct: 0,
    monthlyPayrollBurnInr: 0,
    highFlightRiskCount: 0,
    attritionCount: 0,
    avgEnps: null,
    presentTodayCount: 0,
  };
  const depts: any[] = Array.isArray(resData?.departmentBreakdown) ? resData.departmentBreakdown : [];
  const watchlist: any[] = Array.isArray(resData?.flightRiskWatchlist) ? resData.flightRiskWatchlist : [];

  const askMut = useMutation({
    mutationFn: async (qOverride?: string) =>
      api.post("/hr/people-analytics-ai/ask", { question: (qOverride ?? question).trim() }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      setAiAnswer({ question: data.question, intent: data.intent, answer: data.answer });
      setQuestion("");
    },
    onError: (err: any) => toast.error(err?.message || "Query failed."),
  });

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="People Analytics & AI Workforce Intelligence"
        description="Predictive flight-risk scoring, live DEI & department CTC cost trends, and natural-language HR queries against your live organization database."
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <span className="text-xs">
              Activate the <code>people-analytics-ai</code> add-on from the App Marketplace to unlock predictive workforce intelligence.
            </span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          {error && (
            <Alert variant="ghost-danger">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <span className="text-xs">{(error as any)?.message || "Failed to load people analytics telemetry."}</span>
                <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Active Workforce</p>
                <p className="text-2xl font-bold text-foreground mt-1">{metrics.activeHeadcount}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{metrics.presentTodayCount} present today</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">High Flight Risk</p>
                <p className="text-2xl font-bold text-rose-600 mt-1">{metrics.highFlightRiskCount}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{metrics.attritionCount} historical exits</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">DEI Gender Ratio</p>
                <p className="text-2xl font-bold text-primary mt-1">{metrics.femalePct}% F</p>
                <p className="text-xs text-muted-foreground mt-0.5">{metrics.malePct}% Male</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Monthly CTC Burn</p>
                <p className="text-xl font-bold text-emerald-600 mt-1">
                  {formatCurrency(Math.round(Number(metrics.monthlyPayrollBurnInr || 0)))}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">eNPS: {metrics.avgEnps ?? "—"}</p>
              </CardContent>
            </Card>
          </div>

          {/* Natural-Language HR Query Copilot */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Ask People Analytics Copilot</CardTitle>
              <CardDescription className="text-xs">Ask plain-English leadership questions backed by live multi-tenant HR metrics.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={askMut.isPending}
                    onClick={() => askMut.mutate(q)}
                    className="px-2.5 py-1 text-[11px] rounded-md border border-border bg-muted/40 hover:bg-primary/10 hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  maxLength={500}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && question.trim() && !askMut.isPending) {
                      askMut.mutate(undefined);
                    }
                  }}
                  placeholder="Ask about flight risk, DEI, monthly payroll cost, attendance, or eNPS..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <Button variant="primary" disabled={!question.trim() || askMut.isPending} onClick={() => askMut.mutate(undefined)}>
                  <i className="ph ph-sparkle mr-1.5" />
                  {askMut.isPending ? "Analyzing..." : "Ask"}
                </Button>
              </div>
              {aiAnswer && (
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 text-sm space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-primary">Live Insight</span>
                    <Badge variant="soft">{aiAnswer.intent}</Badge>
                  </div>
                  <p className="text-foreground">{aiAnswer.answer}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground text-sm">
                <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                <p>Computing live workforce flight-risk &amp; cost intelligence...</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader><CardTitle className="text-base font-semibold">Predictive Flight-Risk Watchlist</CardTitle></CardHeader>
                <CardContent>
                  {watchlist.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">
                      No active employees scored yet. Add active employees to evaluate flight-risk signals.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Employee</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Risk Signals</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {watchlist.slice(0, 12).map((w) => (
                            <tr key={w.employeeId} className="border-b border-border/60 hover:bg-muted/40">
                              <td className="p-2.5">
                                <div className="font-semibold">{w.employeeName}</div>
                                <div className="text-[10px] text-muted-foreground">{w.departmentName} • {w.tenureMonths}m tenure</div>
                              </td>
                              <td className="p-2.5 text-muted-foreground">{(w.factors || []).join("; ") || "Stable retention profile"}</td>
                              <td className="p-2.5 text-right">
                                <Badge variant={w.band === "high" ? "warning" : w.band === "medium" ? "info" : "success"}>
                                  {w.riskScore}/100 ({w.band})
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs h-fit">
                <CardHeader><CardTitle className="text-base font-semibold">Department Headcount &amp; Monthly Cost</CardTitle></CardHeader>
                <CardContent className="space-y-2.5">
                  {depts.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">No department cost data available yet.</p>
                  ) : (
                    depts.map((d) => (
                      <div key={d.name} className="p-3 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-foreground">{d.name}</p>
                          <p className="text-[11px] text-muted-foreground">{d.count} active staff</p>
                        </div>
                        <span className="font-bold text-foreground">{formatCurrency(Math.round(Number(d.monthlyCost || 0)))}/mo</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
