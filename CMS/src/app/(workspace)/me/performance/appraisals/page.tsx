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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

type TabId = "my" | "peers" | "team" | "feedback";

const STAGE_META: Record<string, { label: string; variant: "soft" | "info" | "warning" | "success" | "purple" }> = {
  enrolled: { label: "Self-Review Pending", variant: "warning" },
  self_submitted: { label: "Self Submitted", variant: "info" },
  manager_submitted: { label: "Manager Reviewed", variant: "info" },
  skip_approved: { label: "Skip-Level Approved", variant: "purple" },
  calibrated: { label: "Calibrated", variant: "purple" },
  published: { label: "Published — Ready to Acknowledge", variant: "success" },
  acknowledged: { label: "Acknowledged", variant: "success" },
};

const NINE_BOX_LABELS: Record<string, string> = {
  star: "Star / Future Leader",
  high_potential: "High Potential",
  high_performer: "High Performer",
  core_player: "Core Player",
  trusted_expert: "Trusted Expert",
  effective_contributor: "Effective Contributor",
  enigma: "Enigma",
  inconsistent: "Inconsistent",
  underperformer: "Focus / Development",
};

export default function MyAppraisalsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("my");

  // Self-review modal state
  const [selfTarget, setSelfTarget] = useState<any>(null);
  const [selfScore, setSelfScore] = useState("4");
  const [selfComments, setSelfComments] = useState("");
  const [selfHighlights, setSelfHighlights] = useState("");

  // Nominate peers modal state
  const [nominateTarget, setNominateTarget] = useState<any>(null);
  const [selectedPeerIds, setSelectedPeerIds] = useState<string[]>([]);
  const [peerRelationship, setPeerRelationship] = useState("peer");

  // Acknowledge modal state
  const [ackTarget, setAckTarget] = useState<any>(null);
  const [ackRemarks, setAckRemarks] = useState("");

  // 360 peer feedback submission modal state
  const [peerFbTarget, setPeerFbTarget] = useState<any>(null);
  const [peerRating, setPeerRating] = useState("4");
  const [peerStrengths, setPeerStrengths] = useState("");
  const [peerImprovements, setPeerImprovements] = useState("");

  // Team review (manager / skip) modal state
  const [teamTarget, setTeamTarget] = useState<any>(null);
  const [teamScore, setTeamScore] = useState("4");
  const [teamPotential, setTeamPotential] = useState("medium");
  const [teamComments, setTeamComments] = useState("");

  // Continuous feedback modal state
  const [sendFbOpen, setSendFbOpen] = useState(false);
  const [fbToId, setFbToId] = useState("");
  const [fbType, setFbType] = useState("praise");
  const [fbVisibility, setFbVisibility] = useState("public");
  const [fbMessage, setFbMessage] = useState("");
  const [fbTags, setFbTags] = useState("");

  const { data: overviewRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-appraisals-overview"],
    queryFn: async () => {
      const res: any = await api.get("/me/appraisals/my-overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const employee = overviewRes?.employee || null;
  const myAppraisals: any[] = Array.isArray(overviewRes?.myAppraisals) ? overviewRes.myAppraisals : [];
  const peerInbox: any[] = Array.isArray(overviewRes?.peerInbox) ? overviewRes.peerInbox : [];
  const teamReviews: any[] = Array.isArray(overviewRes?.teamReviews) ? overviewRes.teamReviews : [];
  const continuousFeedback: any[] = Array.isArray(overviewRes?.continuousFeedback) ? overviewRes.continuousFeedback : [];
  const colleagues: any[] = Array.isArray(overviewRes?.colleagues) ? overviewRes.colleagues : [];

  const pendingPeerCount = peerInbox.filter((p) => p.status !== "submitted").length;
  const pendingTeamCount = teamReviews.filter(
    (r) =>
      (r.reviewRole === "manager" && !r.managerSubmittedAt) ||
      (r.reviewRole === "skip_manager" && !r.skipApprovedAt)
  ).length;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["me-appraisals-overview"] });
  };

  const selfReviewMut = useMutation({
    mutationFn: async () => {
      const goalsArr = selfHighlights
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title) => ({ title, status: "completed" }));
      return api.post(`/me/appraisals/participants/${selfTarget.id}/self-review`, {
        selfScore: Number(selfScore),
        selfComments,
        selfGoalsJson: goalsArr.length > 0 ? goalsArr : null,
      });
    },
    onSuccess: () => {
      toast.success("Self-review submitted successfully.");
      setSelfTarget(null);
      setSelfComments("");
      setSelfHighlights("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit self-review."),
  });

  const nominatePeersMut = useMutation({
    mutationFn: async () =>
      api.post(`/me/appraisals/participants/${nominateTarget.id}/peers`, {
        reviewerIds: selectedPeerIds,
        relationship: peerRelationship,
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`Nominated ${data.nominatedCount ?? selectedPeerIds.length} 360° peer reviewer(s).`);
      setNominateTarget(null);
      setSelectedPeerIds([]);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to nominate peers."),
  });

  const acknowledgeMut = useMutation({
    mutationFn: async () =>
      api.post(`/me/appraisals/participants/${ackTarget.id}/acknowledge`, {
        remarks: ackRemarks,
      }),
    onSuccess: () => {
      toast.success("Appraisal rating acknowledged.");
      setAckTarget(null);
      setAckRemarks("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to acknowledge appraisal."),
  });

  const submitPeerFbMut = useMutation({
    mutationFn: async () =>
      api.post(`/me/appraisals/peer-feedback/${peerFbTarget.id}/submit`, {
        rating: Number(peerRating),
        strengths: peerStrengths,
        improvements: peerImprovements,
      }),
    onSuccess: () => {
      toast.success("Anonymous 360° peer feedback submitted.");
      setPeerFbTarget(null);
      setPeerStrengths("");
      setPeerImprovements("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit peer feedback."),
  });

  const submitTeamReviewMut = useMutation({
    mutationFn: async () => {
      if (teamTarget.reviewRole === "skip_manager") {
        return api.post(`/me/appraisals/participants/${teamTarget.id}/skip-review`, {
          skipManagerScore: Number(teamScore),
          skipManagerComments: teamComments,
        });
      }
      return api.post(`/me/appraisals/participants/${teamTarget.id}/manager-review`, {
        managerScore: Number(teamScore),
        potentialRating: teamPotential,
        managerComments: teamComments,
      });
    },
    onSuccess: () => {
      toast.success(
        teamTarget?.reviewRole === "skip_manager"
          ? "Skip-level manager review submitted."
          : "Manager evaluation submitted."
      );
      setTeamTarget(null);
      setTeamComments("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit team evaluation."),
  });

  const sendFeedbackMut = useMutation({
    mutationFn: async () =>
      api.post("/me/appraisals/continuous-feedback", {
        toEmployeeId: fbToId,
        type: fbType,
        visibility: fbVisibility,
        message: fbMessage,
        tags: fbTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success("Feedback posted.");
      setSendFbOpen(false);
      setFbToId("");
      setFbMessage("");
      setFbTags("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send feedback."),
  });

  const togglePeerSelection = (id: string) => {
    setSelectedPeerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Appraisals & 360° Reviews"
        description="Complete self-evaluations, nominate and respond to anonymous 360° peers, review direct reports, and exchange continuous feedback."
        actions={
          !addonLocked && (
            <Button variant="primary" onClick={() => setSendFbOpen(true)}>
              <i className="ph ph-chats-circle mr-2" />
              Give Feedback
            </Button>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">Enterprise Appraisal Cycle Engine Add-on Required</p>
                <p className="text-xs opacity-90">
                  Your organization has not enabled the <code>appraisal-cycles</code> add-on yet. Ask your Tenant Admin to activate it from the App Marketplace.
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
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">My Cycles</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{myAppraisals.length}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {myAppraisals.filter((a) => a.stage === "enrolled").length} awaiting self-review
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-medal text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">360° Peer Requests</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{pendingPeerCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {peerInbox.length} total assigned to you
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-users-three text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Team Reviews</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{pendingTeamCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {teamReviews.length} report(s) in active cycles
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-user-check text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Continuous Feedback</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{continuousFeedback.length}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Praise, coaching &amp; 1:1 notes
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-sparkle text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "my", label: "My Appraisals", icon: "ph-medal", count: myAppraisals.length },
                { id: "peers", label: "360° Peer Inbox", icon: "ph-users-three", count: pendingPeerCount },
                { id: "team", label: "My Team Reviews", icon: "ph-user-check", count: teamReviews.length },
                { id: "feedback", label: "Continuous Feedback", icon: "ph-chats-circle", count: continuousFeedback.length },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                variant={activeTab === tab.id ? "primary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab(tab.id)}
              >
                <i className={`ph ${tab.icon} mr-1.5`} />
                {tab.label}
                {tab.count > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full bg-background/20">
                    {tab.count}
                  </span>
                )}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground">
                <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                <p className="text-sm">Loading your appraisal workspace...</p>
              </CardContent>
            </Card>
          ) : !employee ? (
            <Alert variant="info">
              <div className="flex items-center gap-2">
                <i className="ph ph-info text-lg" />
                <span>Your user account is not linked to an active employee profile in this organization yet.</span>
              </div>
            </Alert>
          ) : null}

          {/* TAB 1: MY APPRAISALS */}
          {!isLoading && employee && activeTab === "my" && (
            <div className="space-y-4">
              {myAppraisals.length === 0 ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-8 text-center text-muted-foreground">
                    <i className="ph ph-medal text-3xl mb-2 opacity-60" />
                    <p className="font-medium text-foreground">No Appraisal Cycles Assigned Yet</p>
                    <p className="text-xs mt-1">
                      When HR launches an appraisal cycle and enrolls your department, it will appear here.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                myAppraisals.map((item) => {
                  const stageInfo = STAGE_META[item.stage] || { label: item.stage, variant: "soft" as const };
                  const peerCount = Array.isArray(item.peerFeedbacks) ? item.peerFeedbacks.length : 0;
                  const peerDone = Array.isArray(item.peerFeedbacks)
                    ? item.peerFeedbacks.filter((f: any) => f.status === "submitted").length
                    : 0;
                  const canSubmitSelf = ["enrolled", "self_submitted"].includes(item.stage);
                  const canAcknowledge = item.stage === "published";
                  const showFinal = ["published", "acknowledged"].includes(item.stage);

                  return (
                    <Card key={item.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                      <CardHeader className="pb-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <CardTitle className="text-base font-semibold">
                                {item.cycle?.name || "Appraisal Cycle"}
                              </CardTitle>
                              <Badge variant="soft">FY {item.cycle?.financialYear || "—"}</Badge>
                              <Badge variant={stageInfo.variant}>{stageInfo.label}</Badge>
                            </div>
                            <CardDescription className="text-xs mt-1">
                              Reporting Manager:{" "}
                              {item.manager
                                ? `${item.manager.firstName} ${item.manager.lastName}`
                                : "Not Assigned"}
                              {" • "}
                              360° Peers: {peerDone}/{peerCount} submitted
                            </CardDescription>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {canSubmitSelf && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  setSelfTarget(item);
                                  setSelfScore(String(item.selfScore || 4));
                                  setSelfComments(item.selfComments || "");
                                  setSelfHighlights("");
                                }}
                              >
                                <i className="ph ph-pencil-simple mr-1.5" />
                                {item.selfSubmittedAt ? "Update Self-Review" : "Submit Self-Review"}
                              </Button>
                            )}
                            {!showFinal && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setNominateTarget(item);
                                  setSelectedPeerIds([]);
                                  setPeerRelationship("peer");
                                }}
                              >
                                <i className="ph ph-user-plus mr-1.5" />
                                Nominate 360° Peers
                              </Button>
                            )}
                            {canAcknowledge && (
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => {
                                  setAckTarget(item);
                                  setAckRemarks("");
                                }}
                              >
                                <i className="ph ph-check-circle mr-1.5" />
                                Acknowledge Rating
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="pt-0 space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border/60">
                          <div className="p-2.5 rounded-lg bg-muted/40">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Self Score</p>
                            <p className="text-lg font-bold text-foreground">
                              {item.selfScore != null ? `${Number(item.selfScore).toFixed(2)} / 5` : "—"}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-muted/40">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">360° Peer Avg</p>
                            <p className="text-lg font-bold text-foreground">
                              {(item.peer360Score ?? item.peerAvgScore) != null
                                ? `${Number(item.peer360Score ?? item.peerAvgScore).toFixed(2)} / 5`
                                : "—"}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-muted/40">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Final Published Rating</p>
                            <p className="text-lg font-bold text-primary">
                              {showFinal &&
                              (item.calibratedRating ?? item.computedWeightedScore ?? item.computedScore) != null
                                ? `${Number(
                                    item.calibratedRating ?? item.computedWeightedScore ?? item.computedScore
                                  ).toFixed(2)} / 5`
                                : "Pending Publish"}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-muted/40">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">9-Box Talent Band</p>
                            <p className="text-sm font-semibold text-foreground mt-1">
                              {showFinal && item.nineBoxCell
                                ? NINE_BOX_LABELS[item.nineBoxCell] || item.nineBoxCell
                                : "—"}
                            </p>
                          </div>
                        </div>

                        {item.selfComments && (
                          <div className="text-xs bg-muted/30 rounded-lg p-3 border border-border/50">
                            <span className="font-semibold text-foreground">Your Self-Review Summary: </span>
                            <span className="text-muted-foreground">{item.selfComments}</span>
                          </div>
                        )}

                        {showFinal && item.managerComments && (
                          <div className="text-xs bg-emerald-500/5 rounded-lg p-3 border border-emerald-500/20">
                            <span className="font-semibold text-emerald-700">Published Manager Feedback: </span>
                            <span className="text-foreground">{item.managerComments}</span>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: 360° PEER FEEDBACK INBOX */}
          {!isLoading && employee && activeTab === "peers" && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold">360° Peer Feedback Inbox</CardTitle>
                <CardDescription className="text-xs">
                  Responses are anonymized before sharing with the reviewee. Submit balanced strengths and growth suggestions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {peerInbox.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    You have no pending or completed 360° peer feedback nominations.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Colleague</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Cycle</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Relationship</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {peerInbox.map((fb) => {
                          const targetEmp = fb.participant?.employee;
                          return (
                            <tr key={fb.id} className="border-b border-border/60 hover:bg-muted/40 transition-colors">
                              <td className="p-3">
                                <p className="font-medium text-foreground">
                                  {targetEmp ? `${targetEmp.firstName} ${targetEmp.lastName}` : "Colleague"}
                                </p>
                                <p className="text-xs text-muted-foreground">{targetEmp?.position || "Employee"}</p>
                              </td>
                              <td className="p-3 text-xs text-muted-foreground">
                                {fb.participant?.cycle?.name || "—"} ({fb.participant?.cycle?.financialYear || "—"})
                              </td>
                              <td className="p-3">
                                <Badge variant="soft" className="capitalize">
                                  {String(fb.relationship || "peer").replace(/_/g, " ")}
                                </Badge>
                              </td>
                              <td className="p-3">
                                {fb.status === "submitted" ? (
                                  <Badge variant="success">Submitted ({fb.rating}/5)</Badge>
                                ) : (
                                  <Badge variant="warning">Pending</Badge>
                                )}
                              </td>
                              <td className="p-3 text-right">
                                <Button
                                  size="xs"
                                  variant={fb.status === "submitted" ? "outline" : "primary"}
                                  onClick={() => {
                                    setPeerFbTarget(fb);
                                    setPeerRating(String(fb.rating || 4));
                                    setPeerStrengths(fb.strengths || "");
                                    setPeerImprovements(fb.improvements || "");
                                  }}
                                >
                                  <i className="ph ph-note-pencil mr-1" />
                                  {fb.status === "submitted" ? "Update" : "Give 360° Input"}
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 3: MY TEAM REVIEWS (MANAGER & SKIP-LEVEL) */}
          {!isLoading && employee && activeTab === "team" && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Direct &amp; Skip-Level Team Evaluations</CardTitle>
                <CardDescription className="text-xs">
                  Evaluate performance and 9-Box growth potential for employees reporting to you.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {teamReviews.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    No direct or skip-level team members are currently enrolled in an appraisal cycle.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Cycle &amp; Role</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Self / Peer</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Manager / Potential</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Stage</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teamReviews.map((row) => {
                          const stageInfo = STAGE_META[row.stage] || { label: row.stage, variant: "soft" as const };
                          const isSkip = row.reviewRole === "skip_manager";
                          return (
                            <tr key={row.id} className="border-b border-border/60 hover:bg-muted/40 transition-colors">
                              <td className="p-3">
                                <p className="font-medium text-foreground">
                                  {row.employee?.firstName} {row.employee?.lastName}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {row.employee?.employeeCode} • {row.department?.name || row.employee?.position || "—"}
                                </p>
                              </td>
                              <td className="p-3">
                                <p className="text-xs font-medium text-foreground">{row.cycle?.name || "—"}</p>
                                <Badge variant={isSkip ? "purple" : "info"} className="mt-0.5">
                                  {isSkip ? "Skip-Level Approver" : "Reporting Manager"}
                                </Badge>
                              </td>
                              <td className="p-3 text-xs">
                                <div>Self: <strong>{row.selfScore != null ? Number(row.selfScore).toFixed(1) : "—"}</strong></div>
                                <div>360°: <strong>{row.peerAvgScore != null ? Number(row.peerAvgScore).toFixed(1) : "—"}</strong></div>
                              </td>
                              <td className="p-3 text-xs">
                                <div>Score: <strong>{row.managerScore != null ? Number(row.managerScore).toFixed(1) : "—"}</strong></div>
                                <div className="capitalize">Potential: <strong>{row.potentialRating || "medium"}</strong></div>
                              </td>
                              <td className="p-3">
                                <Badge variant={stageInfo.variant}>{stageInfo.label}</Badge>
                              </td>
                              <td className="p-3 text-right">
                                <Button
                                  size="xs"
                                  variant="primary"
                                  onClick={() => {
                                    setTeamTarget(row);
                                    setTeamScore(
                                      String(isSkip ? row.skipManagerScore || row.managerScore || 4 : row.managerScore || 4)
                                    );
                                    setTeamPotential(row.potentialRating || "medium");
                                    setTeamComments(
                                      isSkip ? row.skipManagerComments || "" : row.managerComments || ""
                                    );
                                  }}
                                >
                                  <i className="ph ph-clipboard-text mr-1" />
                                  {isSkip ? "Skip Review" : "Evaluate"}
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 4: CONTINUOUS FEEDBACK WALL */}
          {!isLoading && employee && activeTab === "feedback" && (
            <div className="space-y-4">
              {continuousFeedback.length === 0 ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-8 text-center text-muted-foreground">
                    <i className="ph ph-chats-circle text-3xl mb-2 opacity-60" />
                    <p className="font-medium text-foreground">No Continuous Feedback Yet</p>
                    <p className="text-xs mt-1">
                      Share real-time praise, constructive coaching, or 1:1 check-in notes with colleagues.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {continuousFeedback.map((fb) => (
                    <Card key={fb.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                      <CardContent className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge
                              variant={
                                fb.type === "praise"
                                  ? "success"
                                  : fb.type === "coaching"
                                  ? "warning"
                                  : "info"
                              }
                              className="capitalize"
                            >
                              {fb.type}
                            </Badge>
                            <Badge variant="soft" className="capitalize">
                              {String(fb.visibility || "public").replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {fb.createdAt ? new Date(fb.createdAt).toLocaleDateString("en-IN") : ""}
                          </span>
                        </div>
                        <p className="text-sm text-foreground leading-relaxed">{fb.message}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-muted-foreground">
                          <span>
                            From <strong className="text-foreground">{fb.fromEmployee?.firstName} {fb.fromEmployee?.lastName}</strong>
                            {" → "}
                            <strong className="text-foreground">{fb.toEmployee?.firstName} {fb.toEmployee?.lastName}</strong>
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Self-Review Modal */}
      <Dialog open={Boolean(selfTarget)} onOpenChange={(open) => !open && setSelfTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Self-Review — {selfTarget?.cycle?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Self Rating (1.0 – 5.0)</label>
              <input
                type="number"
                min="1"
                max="5"
                step="0.1"
                value={selfScore}
                onChange={(e) => setSelfScore(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Key Achievements (one per line)</label>
              <textarea
                rows={3}
                value={selfHighlights}
                onChange={(e) => setSelfHighlights(e.target.value)}
                placeholder="Delivered Q3 compliance rollout ahead of deadline..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Self-Reflection &amp; Growth Goals</label>
              <textarea
                rows={3}
                value={selfComments}
                onChange={(e) => setSelfComments(e.target.value)}
                placeholder="Summarize your impact, learnings, and priorities for next cycle..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelfTarget(null)}>Cancel</Button>
            <Button variant="primary" disabled={selfReviewMut.isPending} onClick={() => selfReviewMut.mutate()}>
              {selfReviewMut.isPending ? "Submitting..." : "Submit Self-Review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nominate 360° Peers Modal */}
      <Dialog open={Boolean(nominateTarget)} onOpenChange={(open) => !open && setNominateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nominate 360° Peer Reviewers</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Working Relationship</label>
              <select
                value={peerRelationship}
                onChange={(e) => setPeerRelationship(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="peer">Same-Team Peer</option>
                <option value="cross_functional">Cross-Functional Collaborator</option>
                <option value="direct_report">Direct Report (Upward Feedback)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1.5">
                Select Colleagues ({selectedPeerIds.length} selected)
              </label>
              <div className="max-h-56 overflow-y-auto border border-border rounded-lg divide-y divide-border/60">
                {colleagues.length === 0 ? (
                  <p className="p-3 text-xs text-muted-foreground">No colleagues available to nominate.</p>
                ) : (
                  colleagues.map((col) => {
                    const checked = selectedPeerIds.includes(col.id);
                    return (
                      <label
                        key={col.id}
                        className="flex items-center gap-2.5 p-2.5 hover:bg-muted/40 cursor-pointer text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePeerSelection(col.id)}
                          className="rounded border-border"
                        />
                        <div>
                          <p className="font-medium text-foreground leading-tight">
                            {col.firstName} {col.lastName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{col.position || "Employee"}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNominateTarget(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={selectedPeerIds.length === 0 || nominatePeersMut.isPending}
              onClick={() => nominatePeersMut.mutate()}
            >
              {nominatePeersMut.isPending ? "Sending..." : `Send ${selectedPeerIds.length} Request(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Acknowledge Rating Modal */}
      <Dialog open={Boolean(ackTarget)} onOpenChange={(open) => !open && setAckTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Acknowledge Published Appraisal</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Alert variant="info">
              <div className="text-xs">
                Final Rating: <strong>{Number(ackTarget?.calibratedRating ?? ackTarget?.computedScore ?? 0).toFixed(2)} / 5</strong>
                {ackTarget?.nineBoxCell ? ` • ${NINE_BOX_LABELS[ackTarget.nineBoxCell] || ackTarget.nineBoxCell}` : ""}
              </div>
            </Alert>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Optional Acknowledgement Remarks</label>
              <textarea
                rows={3}
                value={ackRemarks}
                onChange={(e) => setAckRemarks(e.target.value)}
                placeholder="Thank you for the constructive discussion..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAckTarget(null)}>Cancel</Button>
            <Button variant="success" disabled={acknowledgeMut.isPending} onClick={() => acknowledgeMut.mutate()}>
              {acknowledgeMut.isPending ? "Saving..." : "Confirm Acknowledgement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Submit 360° Peer Feedback Modal */}
      <Dialog open={Boolean(peerFbTarget)} onOpenChange={(open) => !open && setPeerFbTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              360° Feedback for {peerFbTarget?.participant?.employee?.firstName}{" "}
              {peerFbTarget?.participant?.employee?.lastName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Collaboration &amp; Impact Rating (1–5)</label>
              <input
                type="number"
                min="1"
                max="5"
                step="0.5"
                value={peerRating}
                onChange={(e) => setPeerRating(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Key Strengths</label>
              <textarea
                rows={3}
                value={peerStrengths}
                onChange={(e) => setPeerStrengths(e.target.value)}
                placeholder="What should this colleague keep doing?"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Areas for Growth</label>
              <textarea
                rows={3}
                value={peerImprovements}
                onChange={(e) => setPeerImprovements(e.target.value)}
                placeholder="Where can they create even bigger impact?"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPeerFbTarget(null)}>Cancel</Button>
            <Button variant="primary" disabled={submitPeerFbMut.isPending} onClick={() => submitPeerFbMut.mutate()}>
              {submitPeerFbMut.isPending ? "Submitting..." : "Submit Anonymous Feedback"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manager / Skip-Level Review Modal */}
      <Dialog open={Boolean(teamTarget)} onOpenChange={(open) => !open && setTeamTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {teamTarget?.reviewRole === "skip_manager" ? "Skip-Level Review" : "Manager Evaluation"} —{" "}
              {teamTarget?.employee?.firstName} {teamTarget?.employee?.lastName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Performance Score (1.0 – 5.0)</label>
              <input
                type="number"
                min="1"
                max="5"
                step="0.1"
                value={teamScore}
                onChange={(e) => setTeamScore(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            {teamTarget?.reviewRole !== "skip_manager" && (
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">9-Box Potential Rating</label>
                <select
                  value={teamPotential}
                  onChange={(e) => setTeamPotential(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="low">Low Potential</option>
                  <option value="medium">Medium Potential</option>
                  <option value="high">High Potential</option>
                </select>
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Evaluation Comments</label>
              <textarea
                rows={4}
                value={teamComments}
                onChange={(e) => setTeamComments(e.target.value)}
                placeholder="Provide clear, evidence-backed performance rationale..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTeamTarget(null)}>Cancel</Button>
            <Button variant="primary" disabled={submitTeamReviewMut.isPending} onClick={() => submitTeamReviewMut.mutate()}>
              {submitTeamReviewMut.isPending ? "Saving..." : "Submit Review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send Continuous Feedback Modal */}
      <Dialog open={sendFbOpen} onOpenChange={setSendFbOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Continuous Feedback</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Colleague</label>
              <select
                value={fbToId}
                onChange={(e) => setFbToId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Select recipient...</option>
                {colleagues.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.lastName} {c.position ? `(${c.position})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Type</label>
                <select
                  value={fbType}
                  onChange={(e) => setFbType(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="praise">Praise</option>
                  <option value="coaching">Coaching</option>
                  <option value="checkin_1on1">1:1 Check-in Note</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Visibility</label>
                <select
                  value={fbVisibility}
                  onChange={(e) => setFbVisibility(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="public">Public Appreciation</option>
                  <option value="private_both">Private (Sender &amp; Recipient)</option>
                  <option value="manager_only">Manager Visible</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Message</label>
              <textarea
                rows={3}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Write clear, actionable feedback..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Tags (comma-separated, optional)</label>
              <input
                type="text"
                value={fbTags}
                onChange={(e) => setFbTags(e.target.value)}
                placeholder="ownership, teamwork, leadership"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendFbOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!fbToId || !fbMessage.trim() || sendFeedbackMut.isPending}
              onClick={() => sendFeedbackMut.mutate()}
            >
              {sendFeedbackMut.isPending ? "Posting..." : "Post Feedback"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
