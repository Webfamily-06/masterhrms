'use client';

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";

interface AppealRow {
  id: string;
  warningId: string;
  employeeId: string;
  employeeName: string;
  warningSubject: string;
  reason: string;
  supportingEvidenceUrl?: string | null;
  status: string;
  decisionNotes?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

interface WarningItem {
  id: string;
  employeeId?: string;
  subject?: string;
  title?: string;
  reason?: string;
}

export default function DisciplinaryAppealsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [warningId, setWarningId] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  const [reviewing, setReviewing] = useState<AppealRow | null>(null);
  const [reviewStatus, setReviewStatus] = useState("under_review");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const query = useQuery<{ appeals: AppealRow[]; warnings: WarningItem[] }>({
    queryKey: ["masterhrms-disciplinary-appeals"],
    queryFn: async () => {
      const res: any = await api.get("/v1/masterhrms-suite/disciplinary/appeals");
      const data = res?.data || res || {};
      return {
        appeals: Array.isArray(data.appeals) ? data.appeals : [],
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
      };
    },
    staleTime: 20_000,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const selectedWarning = (query.data?.warnings || []).find((w) => w.id === warningId);
      return api.post("/v1/masterhrms-suite/disciplinary/appeals", {
        warningId,
        employeeId: selectedWarning?.employeeId || undefined,
        reason,
        supportingEvidenceUrl: evidenceUrl || undefined,
      });
    },
    onSuccess: () => {
      setFeedback({ type: "success", text: "Disciplinary appeal submitted for HR review." });
      setShowCreate(false);
      setWarningId("");
      setReason("");
      setEvidenceUrl("");
      queryClient.invalidateQueries({ queryKey: ["masterhrms-disciplinary-appeals"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Failed to submit appeal." });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!reviewing) return;
      return api.patch(`/v1/masterhrms-suite/disciplinary/appeals/${reviewing.id}/review`, {
        status: reviewStatus,
        decisionNotes,
      });
    },
    onSuccess: () => {
      setFeedback({ type: "success", text: "Appeal decision recorded." });
      setReviewing(null);
      setDecisionNotes("");
      queryClient.invalidateQueries({ queryKey: ["masterhrms-disciplinary-appeals"] });
    },
    onError: (err: any) => {
      setFeedback({ type: "danger", text: err?.response?.data?.error || err?.message || "Failed to record decision." });
    },
  });

  const appeals = query.data?.appeals || [];
  const warnings = query.data?.warnings || [];

  const statusBadge = (status: string) => {
    switch (status) {
      case "overturned":
        return <Badge variant="success">Overturned</Badge>;
      case "modified":
        return <Badge variant="info">Modified</Badge>;
      case "upheld":
        return <Badge variant="destructive">Upheld</Badge>;
      case "under_review":
        return <Badge variant="warning">Under Review</Badge>;
      default:
        return <Badge variant="soft">Submitted</Badge>;
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Disciplinary Appeals Workflow"
        description="Structured employee appeals against disciplinary warnings with evidence links, HR review hearings, and final decision audit trail."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Button type="button" size="sm" variant="primary" onClick={() => setShowCreate(true)}>
              <i className="ph ph-scales mr-1.5" />
              Submit Appeal
            </Button>
          </div>
        }
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Appeals", value: appeals.length, icon: "ph-scales", tone: "bg-primary/10 text-primary" },
          {
            label: "Pending Review",
            value: appeals.filter((a) => a.status === "submitted" || a.status === "under_review").length,
            icon: "ph-clock",
            tone: "bg-amber-500/10 text-amber-600",
          },
          {
            label: "Overturned / Modified",
            value: appeals.filter((a) => a.status === "overturned" || a.status === "modified").length,
            icon: "ph-check-circle",
            tone: "bg-emerald-500/10 text-emerald-600",
          },
          {
            label: "Upheld Decisions",
            value: appeals.filter((a) => a.status === "upheld").length,
            icon: "ph-gavel",
            tone: "bg-rose-500/10 text-rose-600",
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{kpi.value}</p>
              </div>
              <div className={`size-10 rounded-lg flex items-center justify-center ${kpi.tone}`}>
                <i className={`ph-duotone ${kpi.icon} text-xl`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {showCreate && (
        <Card className="border border-primary/40 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">File a New Disciplinary Appeal</CardTitle>
            <Button type="button" size="xs" variant="ghost" onClick={() => setShowCreate(false)}>
              <i className="ph ph-x" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Disciplinary Warning *</label>
                <select
                  value={warningId}
                  onChange={(e) => setWarningId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="">Select warning record...</option>
                  {warnings.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.subject || w.title || w.reason || `Warning ${w.id.slice(0, 8)}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Supporting Evidence URL (Optional)</label>
                <Input
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Appeal Statement &amp; Justification *</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain the grounds for contesting or modifying this disciplinary warning..."
                className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => createMutation.mutate()}
                disabled={!warningId || !reason.trim() || createMutation.isPending}
              >
                <i className="ph ph-paper-plane-tilt mr-1.5" />
                Submit Appeal
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {reviewing && (
        <Card className="border border-amber-500/40 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">
              Review Appeal — {reviewing.employeeName} ({reviewing.warningSubject})
            </CardTitle>
            <Button type="button" size="xs" variant="ghost" onClick={() => setReviewing(null)}>
              <i className="ph ph-x" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground bg-muted/40 p-3 rounded-lg">{reviewing.reason}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Decision Status</label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="under_review">Under Review</option>
                  <option value="upheld">Upheld (Warning Stands)</option>
                  <option value="modified">Modified (Reduced Severity)</option>
                  <option value="overturned">Overturned (Warning Dismissed)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Decision Notes</label>
                <Input
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Enter HR panel rationale..."
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setReviewing(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => reviewMutation.mutate()}
                disabled={reviewMutation.isPending}
              >
                <i className="ph ph-check mr-1.5" />
                Save Decision
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-semibold">Appeal Case Register</CardTitle>
          <Badge variant="soft">{appeals.length} Cases</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading appeals register...</div>
          ) : appeals.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="cases"
                title="No disciplinary appeals filed"
                description="When employees contest a disciplinary warning, submitted appeals and HR review decisions appear here."
                actionLabel="Submit Appeal"
                onAction={() => setShowCreate(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/80">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Employee</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Warning / Grounds</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                    <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Decision Notes</th>
                    <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {appeals.map((a) => (
                    <tr key={a.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <div className="font-medium text-foreground">{a.employeeName}</div>
                        <div className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleDateString()}</div>
                      </td>
                      <td className="p-3 max-w-md">
                        <div className="font-medium text-foreground">{a.warningSubject}</div>
                        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{a.reason}</div>
                      </td>
                      <td className="p-3">{statusBadge(a.status)}</td>
                      <td className="p-3 text-xs text-muted-foreground max-w-xs">{a.decisionNotes || "Pending HR panel decision"}</td>
                      <td className="p-3 text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setReviewing(a);
                            setReviewStatus(a.status === "submitted" ? "under_review" : a.status);
                            setDecisionNotes(a.decisionNotes || "");
                          }}
                        >
                          <i className="ph ph-gavel mr-1" />
                          Review
                        </Button>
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
