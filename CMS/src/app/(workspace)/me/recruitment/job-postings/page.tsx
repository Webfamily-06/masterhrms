"use client";

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Briefcase, Search, Eye, Send, MapPin, Building2, CheckCircle2, Users, RefreshCw } from "lucide-react";

export default function MeJobPostingsPage() {
  const [search, setSearch] = useState("");
  const [selectedJob, setSelectedJob] = useState<any | null>(null);
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());

  const { data: jobs = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-internal-job-postings"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/recruitment/job-postings");
      return unwrapArray<any>(res);
    },
  });

  // M-P1-15: Real internal application wired to POST /api/me/recruitment/job-postings/:id/apply
  const applyMutation = useMutation({
    mutationFn: async (jobId: string) =>
      api.post(`/api/me/recruitment/job-postings/${jobId}/apply`, {}),
    onSuccess: (_data, jobId) => {
      toast.success("Internal application submitted! HR Recruitment will review your profile.");
      setAppliedJobIds((prev) => new Set(prev).add(jobId));
      setSelectedJob(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit internal application");
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j: any) =>
        String(j.title || "").toLowerCase().includes(q) ||
        String(j.department?.name || "").toLowerCase().includes(q) ||
        String(j.branch?.name || j.location || "").toLowerCase().includes(q)
    );
  }, [jobs, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Internal Job Openings"
        description="Explore open internal mobility roles across departments, review role details, apply internally, or refer a colleague."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link to="/me/recruitment/career">
              <Button variant="outline" size="sm" className="h-9 text-xs gap-1.5">
                <Users className="size-3.5" />
                Refer a Friend
              </Button>
            </Link>
          </div>
        }
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Briefcase className="size-4 text-primary" />
              Published Opportunities ({filtered.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Click any opening to read role requirements and apply internally.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search role, department, location..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading open positions...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No internal job openings are currently published.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role Title</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Openings</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((job: any) => {
                    const isApplied = appliedJobIds.has(job.id);
                    const openings = Number(job.openingsCount ?? job.openings ?? 1);
                    return (
                      <TableRow key={job.id}>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => setSelectedJob(job)}
                            className="font-semibold text-sm text-foreground hover:text-primary text-left cursor-pointer"
                          >
                            {job.title}
                          </button>
                          {job.jobCode && (
                            <div className="text-[11px] text-muted-foreground">{job.jobCode}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="size-3.5 text-muted-foreground" />
                            {job.department?.name || "General"}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5 text-primary/70" />
                            {job.branch?.name || job.location || "Hybrid / Office"}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs font-semibold tabular-nums">
                          {openings} {openings === 1 ? "position" : "positions"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize text-xs">
                            {String(job.employmentType || "full_time").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedJob(job)}
                              className="h-8 text-xs gap-1"
                            >
                              <Eye className="size-3.5" />
                              Details
                            </Button>
                            {isApplied ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs gap-1">
                                <CheckCircle2 className="size-3" /> Applied
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                disabled={applyMutation.isPending}
                                onClick={() => setSelectedJob(job)}
                                className="h-8 text-xs gap-1"
                              >
                                <Send className="size-3.5" />
                                Apply Internally
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Job Details & Internal Apply Dialog */}
      <Dialog open={Boolean(selectedJob)} onOpenChange={(o) => !o && setSelectedJob(null)}>
        <DialogContent className="sm:max-w-xl rounded-xl">
          <DialogHeader>
            <DialogTitle>{selectedJob?.title}</DialogTitle>
            <DialogDescription>
              {selectedJob?.department?.name || "Department"} ·{" "}
              {selectedJob?.branch?.name || selectedJob?.location || "Office / Hybrid"} ·{" "}
              {Number(selectedJob?.openingsCount ?? selectedJob?.openings ?? 1)} opening(s)
            </DialogDescription>
          </DialogHeader>
          {selectedJob && (
            <div className="space-y-4 py-2 text-xs max-h-[60vh] overflow-y-auto">
              <div className="p-3 rounded-lg bg-muted/30 space-y-1">
                <p className="font-semibold text-foreground">Role Description</p>
                <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {selectedJob.description || "Detailed job description will be shared by the hiring team."}
                </p>
              </div>
              {selectedJob.requirements && (
                <div className="p-3 rounded-lg bg-muted/30 space-y-1">
                  <p className="font-semibold text-foreground">Requirements &amp; Qualifications</p>
                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {selectedJob.requirements}
                  </p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelectedJob(null)}>
              Close
            </Button>
            {selectedJob && !appliedJobIds.has(selectedJob.id) && (
              <Button
                size="sm"
                disabled={applyMutation.isPending}
                onClick={() => applyMutation.mutate(selectedJob.id)}
                className="gap-1.5"
              >
                <Send className="size-3.5" />
                {applyMutation.isPending ? "Submitting..." : "Confirm Internal Application"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
