"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import { BugReportForm } from "@/common-flows/bug-report/BugReportDialog";

export default function ReportBugPage() {
  const qc = useQueryClient();

  const historyQuery = useQuery({
    queryKey: ["common-my-bug-reports"],
    queryFn: async () => {
      const res = await api.get("/v1/common/bug-reports");
      return ((res as any)?.data?.reports || (res as any)?.reports || []) as Array<any>;
    },
  });

  const reports = historyQuery.data || [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Report a Bug"
        description="Submit technical issues with safe, sanitized device diagnostics. Passwords, access tokens, and private payroll data are never attached."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">New Bug Report</CardTitle>
            <CardDescription className="text-xs">
              You will receive an instant Reference ID (`BUG-...`) upon submission.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BugReportForm
              onSubmitted={() => {
                qc.invalidateQueries({ queryKey: ["common-my-bug-reports"] });
              }}
            />
          </CardContent>
        </Card>

        <Card className="xl:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Your Recent Reports</CardTitle>
            <CardDescription className="text-xs">
              Track issues you have reported from Web, Android, or iOS.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <EmptyState
                compact
                illustration="cases"
                title="No bug reports submitted yet"
                description="Any bugs you submit appear here along with their Reference ID and status."
              />
            ) : (
              <div className="space-y-3">
                {reports.map((r: any) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-border/80 p-3 space-y-1.5 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-primary">{r.referenceId}</span>
                      <Badge variant={r.status === "resolved" ? "success" : "info"} className="text-[10px]">
                        {r.status}
                      </Badge>
                    </div>
                    <div className="text-xs font-semibold text-foreground">{r.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.category} · {r.severity} · {new Date(r.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
