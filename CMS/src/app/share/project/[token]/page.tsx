"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Clock, Flag, Kanban, Loader2 } from "lucide-react";

export default function PublicProjectSharePage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const token = String(params?.token || "");
  const [clientName, setClientName] = useState("");
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery<any>({
    queryKey: ["public-shared-project", token],
    queryFn: async () => {
      const res: any = await api.get(`/projects/public/${encodeURIComponent(token)}`);
      return res?.data || res || null;
    },
    enabled: Boolean(token),
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ milestoneId, decision }: { milestoneId: string; decision: "approved" | "changes_requested" }) =>
      api.post(`/projects/public/${encodeURIComponent(token)}/milestones/${milestoneId}/client-decision`, {
        decision,
        comment: decisionNotes[milestoneId] || "",
        clientName: clientName.trim() || data?.project?.clientName || "Client Stakeholder",
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.decision === "approved"
          ? "Milestone deliverable approved & team notified"
          : "Revision feedback sent to project team"
      );
      queryClient.invalidateQueries({ queryKey: ["public-shared-project", token] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to submit decision"),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !data?.project) {
    return (
      <CompassOtterErrorShell
        code="404"
        testId="project-share-invalid-token"
        brandName="MasterHRMS"
        brandHref="/"
        topActionLabel="Sign in"
        topActionHref="/login"
        headline="Uh-oh! Project share link unavailable"
        subcopy="This public project token has expired, been regenerated, or is no longer active."
        primaryLabel="Take me home"
        primaryHref="/"
      />
    );
  }

  const { project, milestones = [], tasks = [] } = data;

  return (
    <div className="min-h-screen bg-muted/20 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Kanban className="size-5" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">{project.name}</h1>
                  <p className="text-xs text-muted-foreground">
                    {project.clientName ? `Client: ${project.clientName}` : "Interactive Client Delivery Portal"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Your name for sign-off..."
                  className="h-8 w-44 text-xs"
                />
                <Badge variant="soft" className="uppercase text-[11px] font-semibold">
                  {project.status || "in_progress"}
                </Badge>
              </div>
            </div>
            {project.description && (
              <p className="text-sm text-muted-foreground">{project.description}</p>
            )}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground font-medium">Completion Progress</span>
                <span className="font-semibold text-foreground">{project.progress}%</span>
              </div>
              <Progress value={project.progress} className="h-2" />
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Flag className="size-4 text-primary" />
                Milestones &amp; Client Sign-Off ({milestones.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {milestones.length === 0 ? (
                <p className="text-xs text-muted-foreground">No milestones published.</p>
              ) : (
                milestones.map((m: any) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-lg border border-border/70 bg-muted/20 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{m.title}</p>
                        {m.dueDate && (
                          <p className="text-[11px] text-muted-foreground">
                            Target: {String(m.dueDate).slice(0, 10)}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={
                          m.clientApprovalStatus === "approved" || m.status === "completed"
                            ? "success"
                            : m.clientApprovalStatus === "changes_requested"
                              ? "destructive"
                              : "warning"
                        }
                        className="text-[10px]"
                      >
                        {m.clientApprovalStatus === "approved"
                          ? "Client Approved"
                          : m.clientApprovalStatus === "changes_requested"
                            ? "Changes Requested"
                            : m.status === "completed"
                              ? "Completed"
                              : "Awaiting Sign-Off"}
                      </Badge>
                    </div>
                    {m.clientApprovalComment && (
                      <p className="text-[11px] text-muted-foreground italic">
                        Feedback: "{m.clientApprovalComment}"
                      </p>
                    )}
                    <div className="flex items-center gap-1.5 pt-1">
                      <Input
                        value={decisionNotes[m.id] || ""}
                        onChange={(e) => setDecisionNotes((p) => ({ ...p, [m.id]: e.target.value }))}
                        placeholder="Optional approval comment..."
                        className="h-7 text-[11px] flex-1 bg-card"
                      />
                      <Button
                        type="button"
                        size="xs"
                        variant="success"
                        disabled={decisionMutation.isPending}
                        onClick={() => decisionMutation.mutate({ milestoneId: m.id, decision: "approved" })}
                        className="h-7 text-[11px]"
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={decisionMutation.isPending}
                        onClick={() => decisionMutation.mutate({ milestoneId: m.id, decision: "changes_requested" })}
                        className="h-7 text-[11px] text-rose-600"
                      >
                        Revise
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="size-4 text-primary" />
                Deliverables ({tasks.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[380px] overflow-y-auto">
              {tasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No tasks published.</p>
              ) : (
                tasks.map((t: any) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{t.title}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{t.taskKey || "TASK"}</p>
                    </div>
                    <Badge variant={t.status === "done" ? "success" : "outline"} className="text-[10px] shrink-0">
                      {t.status === "done" ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="size-3" /> Done
                        </span>
                      ) : (
                        t.status
                      )}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
