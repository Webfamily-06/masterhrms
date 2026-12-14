"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exportToExcel, exportToPdf, type ExportColumn } from "@/lib/export-utils";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { Briefcase, Users, Calendar, Gift } from "lucide-react";

interface JobPostingItem {
  status?: string;
}

interface CandidateItem {
  firstName?: string;
  lastName?: string;
  name?: string;
  email?: string;
  jobPosting?: { title?: string } | null;
  jobTitle?: string;
  stage?: string;
  status?: string;
  source?: { name?: string } | null;
  sourceName?: string;
}

interface OfferItem {
  status?: string;
}

interface RecruitReportRow {
  name: string;
  email: string;
  job: string;
  stage: string;
  source: string;
}

export default function HrRecruitmentReportPage() {
  const { data: jobs = [], isLoading: loadingJobs } = useQuery<JobPostingItem[]>({
    queryKey: ["hr-report-recruit-jobs"],
    queryFn: async () => unwrapArray<JobPostingItem>(await api.get<unknown>("/hr/recruitment/job-postings").catch(() => [])),
  });

  const { data: candidates = [] } = useQuery<CandidateItem[]>({
    queryKey: ["hr-report-recruit-candidates"],
    queryFn: async () => unwrapArray<CandidateItem>(await api.get<unknown>("/hr/recruitment/candidates").catch(() => [])),
  });

  const { data: interviews = [] } = useQuery<unknown[]>({
    queryKey: ["hr-report-recruit-interviews"],
    queryFn: async () => unwrapArray<unknown>(await api.get<unknown>("/hr/recruitment/interviews").catch(() => [])),
  });

  const { data: offers = [] } = useQuery<OfferItem[]>({
    queryKey: ["hr-report-recruit-offers"],
    queryFn: async () => unwrapArray<OfferItem>(await api.get<unknown>("/hr/recruitment/offers").catch(() => [])),
  });

  const openJobs = jobs.filter((j) =>
    ["open", "published", "active"].includes(String(j.status || "").toLowerCase())
  ).length;

  const acceptedOffers = offers.filter((o) =>
    ["accepted", "signed", "hired"].includes(String(o.status || "").toLowerCase())
  ).length;

  const exportRows: RecruitReportRow[] = useMemo(
    () =>
      candidates.map((c) => ({
        name: `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.name || "—",
        email: c.email || "—",
        job: c.jobPosting?.title || c.jobTitle || "—",
        stage: String(c.stage || c.status || "applied"),
        source: c.source?.name || c.sourceName || "Direct",
      })),
    [candidates]
  );

  const exportCols: ExportColumn<RecruitReportRow>[] = [
    { key: "name", header: "Candidate" },
    { key: "email", header: "Email" },
    { key: "job", header: "Position" },
    { key: "stage", header: "Stage" },
    { key: "source", header: "Source" },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="HR Recruitment & Pipeline Report"
        description="Live requisition throughput, applicant funnel stages, scheduled interviews, and offer acceptance rates."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={exportRows.length === 0}
              onClick={() =>
                exportToExcel({
                  title: "HR Recruitment Report",
                  columns: exportCols,
                  data: exportRows,
                  filename: "hr-recruitment-report",
                })
              }
              className="gap-1.5"
            >
              <ExcelIcon className="size-3.5" />
              Export Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={exportRows.length === 0}
              onClick={() =>
                exportToPdf({
                  title: "HR Recruitment Report",
                  columns: exportCols,
                  data: exportRows,
                  filename: "hr-recruitment-report",
                })
              }
              className="gap-1.5"
            >
              <PdfIcon className="size-3.5" />
              Export PDF
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Open Job Postings"
          value={String(openJobs)}
          description={`${jobs.length} total requisitions`}
          icon={<Briefcase className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Candidates in Funnel"
          value={String(candidates.length)}
          description="Across all stages"
          icon={<Users className="h-4 w-4 text-emerald-600" />}
        />
        <StatCard
          title="Scheduled Interviews"
          value={String(interviews.length)}
          description="Completed & upcoming panels"
          icon={<Calendar className="h-4 w-4 text-sky-600" />}
        />
        <StatCard
          title="Job Offers"
          value={String(offers.length)}
          description={`${acceptedOffers} accepted`}
          icon={<Gift className="h-4 w-4 text-amber-600" />}
        />
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Candidate Funnel Breakdown</CardTitle>
          <CardDescription className="text-xs">
            Live applicant records synced from HR Recruitment (ATS).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingJobs ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading recruitment metrics...</div>
          ) : exportRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No candidates recorded yet.</div>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Candidate</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Email</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Position</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Source</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {exportRows.map((row, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0 hover:bg-muted/40 transition-colors text-xs">
                      <td className="p-3 font-medium text-foreground">{row.name}</td>
                      <td className="p-3 text-muted-foreground">{row.email}</td>
                      <td className="p-3 text-foreground">{row.job}</td>
                      <td className="p-3 text-muted-foreground">{row.source}</td>
                      <td className="p-3">
                        <Badge variant="soft">{row.stage}</Badge>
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
