"use client";

import { useEffect, useState } from "react";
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
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import { HrKudosLeaderboardSection } from "@/components/trophy/hrms-trophy-widgets";


export type EngagementSectionId = "enps" | "polls" | "kudos" | "social" | "rewards";
type TabId = EngagementSectionId;

export default function EngagementSuiteTab({
  initialSection = "enps",
}: {
  initialSection?: EngagementSectionId;
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>(initialSection);

  useEffect(() => {
    setActiveTab(initialSection);
  }, [initialSection]);
  const [socialSearch, setSocialSearch] = useState("");
  const [socialTypeFilter, setSocialTypeFilter] = useState("all");

  // Create Survey Modal
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveyTitle, setSurveyTitle] = useState("");
  const [surveyDesc, setSurveyDesc] = useState("");
  const [surveyType, setSurveyType] = useState("enps");

  // Create Poll Modal
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptionsText, setPollOptionsText] = useState("Hybrid (3 days office)\nFull Remote\nFlexible Shift");

  // Add Reward Item Modal
  const [rewardOpen, setRewardOpen] = useState(false);
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardCategory, setRewardCategory] = useState("voucher");
  const [rewardPoints, setRewardPoints] = useState("100");
  const [rewardStock, setRewardStock] = useState("25");

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-engagement-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/engagement/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const enps = overviewRes?.enps || { totalResponses: 0, enpsScore: 0, band: "No Data", promoterPct: 0, passivePct: 0, detractorPct: 0 };
  const heatmap: any[] = Array.isArray(overviewRes?.departmentHeatmap) ? overviewRes.departmentHeatmap : [];
  const anonymousComments: any[] = Array.isArray(overviewRes?.anonymousComments) ? overviewRes.anonymousComments : [];
  const surveys: any[] = Array.isArray(overviewRes?.surveys) ? overviewRes.surveys : [];
  const polls: any[] = Array.isArray(overviewRes?.polls) ? overviewRes.polls : [];
  const kudos: any[] = Array.isArray(overviewRes?.kudos) ? overviewRes.kudos : [];
  const socialPosts: any[] = Array.isArray(overviewRes?.socialPosts) ? overviewRes.socialPosts : [];
  const rewards: any[] = Array.isArray(overviewRes?.rewards) ? overviewRes.rewards : [];
  const redemptions: any[] = Array.isArray(overviewRes?.redemptions) ? overviewRes.redemptions : [];
  const celebrations: any[] = Array.isArray(overviewRes?.celebrations) ? overviewRes.celebrations : [];
  const stats = overviewRes?.stats || { activeSurveys: 0, activePolls: 0, totalKudosPoints: 0, pendingRedemptions: 0, upcomingCelebrations: 0, socialPostsCount: 0 };

  const filteredSocialPosts = socialPosts.filter((p: any) => {
    if (socialTypeFilter !== "all" && String(p.postType || "update") !== socialTypeFilter) return false;
    if (socialSearch.trim()) {
      const q = socialSearch.toLowerCase();
      const authorName = `${p.author?.firstName || ""} ${p.author?.lastName || ""}`.toLowerCase();
      const content = String(p.content || "").toLowerCase();
      if (!authorName.includes(q) && !content.includes(q)) return false;
    }
    return true;
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-engagement-overview"] });
  };

  const createSurveyMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/engagement/surveys", {
        title: surveyTitle.trim(),
        description: surveyDesc.trim(),
        surveyType,
        isAnonymous: true,
        minAnonymityCount: 3,
      }),
    onSuccess: () => {
      toast.success("Anonymous pulse/eNPS survey launched.");
      setSurveyOpen(false);
      setSurveyTitle("");
      setSurveyDesc("");
      setSurveyType("enps");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to launch survey."),
  });

  const toggleSurveyMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/hr/engagement/surveys/${id}/status`, { status }),
    onSuccess: () => {
      toast.success("Survey status updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update survey status."),
  });

  const createPollMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/engagement/polls", {
        question: pollQuestion.trim(),
        options: pollOptionsText.split("\n").map((s) => s.trim()).filter(Boolean),
        isAnonymous: true,
      }),
    onSuccess: () => {
      toast.success("Quick poll published to all employees.");
      setPollOpen(false);
      setPollQuestion("");
      setPollOptionsText("Hybrid (3 days office)\nFull Remote\nFlexible Shift");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to launch poll."),
  });

  const createRewardMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/engagement/rewards", {
        title: rewardTitle.trim(),
        category: rewardCategory,
        pointsCost: Math.round(Number(rewardPoints)),
        stockCount: rewardStock.trim() !== "" ? Math.round(Number(rewardStock)) : null,
      }),
    onSuccess: () => {
      toast.success("Reward catalog item added.");
      setRewardOpen(false);
      setRewardTitle("");
      setRewardCategory("voucher");
      setRewardPoints("100");
      setRewardStock("25");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create reward item."),
  });

  const fulfillMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "fulfilled" | "rejected" }) =>
      api.post(`/hr/engagement/redemptions/${id}/fulfill`, { status }),
    onSuccess: (res: any, vars) => {
      const data = res?.data || res || {};
      if (vars.status === "rejected") {
        toast.success("Redemption rejected and stock restored.");
      } else {
        toast.success(data.fulfillmentCode ? `Fulfilled! Code: ${data.fulfillmentCode}` : "Redemption fulfilled.");
      }
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process redemption."),
  });

  const pinPostMut = useMutation({
    mutationFn: async ({ id, isPinned }: { id: string; isPinned: boolean }) =>
      api.patch(`/hr/engagement/posts/${id}/pin`, { isPinned }),
    onSuccess: (_res, vars) => {
      toast.success(vars.isPinned ? "Post pinned to top of Social Wall." : "Post unpinned.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update pin status."),
  });

  const deletePostMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/engagement/posts/${id}`),
    onSuccess: () => {
      toast.success("Social wall post removed & audited.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to remove social wall post."),
  });

  const handleSurveySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!surveyTitle.trim()) {
      toast.error("Survey title is required.");
      return;
    }
    createSurveyMut.mutate();
  };

  const handlePollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pollQuestion.trim()) {
      toast.error("Poll question is required.");
      return;
    }
    const opts = pollOptionsText.split("\n").map((s) => s.trim()).filter(Boolean);
    if (opts.length < 2) {
      toast.error("Provide at least 2 poll options (one per line).");
      return;
    }
    createPollMut.mutate();
  };

  const handleRewardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardTitle.trim()) {
      toast.error("Reward name is required.");
      return;
    }
    const pts = Number(rewardPoints);
    if (!Number.isInteger(pts) || pts < 10) {
      toast.error("Points cost must be a whole number of at least 10.");
      return;
    }
    if (rewardStock.trim() !== "") {
      const stk = Number(rewardStock);
      if (!Number.isInteger(stk) || stk < 0) {
        toast.error("Stock quantity must be a whole number (0 or more).");
        return;
      }
    }
    createRewardMut.mutate();
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="Employee Engagement Suite"
        description="Measure anonymous eNPS & pulse sentiment by department, run company polls, celebrate milestones, and manage peer kudos & rewards."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setPollOpen(true)}>
                <i className="ph ph-chart-bar mr-1.5" />
                New Poll
              </Button>
              <Button variant="outline" size="sm" onClick={() => setRewardOpen(true)}>
                <i className="ph ph-gift mr-1.5" />
                Add Reward
              </Button>
              <Button variant="primary" size="sm" onClick={() => setSurveyOpen(true)}>
                <i className="ph ph-sparkle mr-1.5" />
                Launch Survey
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">Employee Engagement Suite Add-on Required</p>
                <p className="text-xs opacity-90">
                  Activate the <code>engagement-suite</code> add-on from the App Marketplace to unlock eNPS surveys, polls, social wall, and peer kudos rewards.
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
          {error && (
            <Alert variant="ghost-danger">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <span className="text-xs">{(error as any)?.message || "Failed to load engagement analytics."}</span>
                <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            </Alert>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Company eNPS</p>
                  <p className="text-2xl font-bold text-primary mt-1">
                    {enps.totalResponses > 0 ? (enps.enpsScore >= 0 ? `+${enps.enpsScore}` : enps.enpsScore) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {enps.band} ({enps.totalResponses} responses)
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-heart-half text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Surveys &amp; Polls</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.activeSurveys + stats.activePolls}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.activeSurveys} surveys • {stats.activePolls} polls</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-clipboard-text text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Peer Kudos Awarded</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">{Number(stats.totalKudosPoints || 0).toLocaleString("en-IN")} pts</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{kudos.length} recognitions shared</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-hands-clapping text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Redemptions &amp; Milestones</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.pendingRedemptions}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.upcomingCelebrations} upcoming celebrations</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-gift text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "enps", label: "eNPS & Pulse Surveys", icon: "ph-heart-half" },
                { id: "polls", label: "Live Polls", icon: "ph-chart-bar" },
                { id: "kudos", label: "Peer Kudos & Celebrations", icon: "ph-hands-clapping" },
                { id: "social", label: `Social Wall & Moderation (${socialPosts.length})`, icon: "ph-chats-circle" },
                { id: "rewards", label: "Reward Catalog & Redemptions", icon: "ph-gift" },
              ] as const
            ).map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={activeTab === t.id ? "primary" : "ghost"}
                onClick={() => setActiveTab(t.id)}
              >
                <i className={`ph ${t.icon} mr-1.5`} />
                {t.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground">
                <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                <p className="text-sm">Loading engagement analytics...</p>
              </CardContent>
            </Card>
          ) : (
            <>
              {activeTab === "enps" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Department Sentiment Heatmap (k-Anonymity Enforced)</CardTitle>
                      <CardDescription className="text-xs">
                        Departments with fewer than 3 responses stay masked automatically to guarantee employee psychological safety.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {enps.totalResponses > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="text-emerald-600 font-semibold">Promoters {enps.promoterPct}%</span>
                            <span className="text-amber-600 font-semibold">Passives {enps.passivePct}%</span>
                            <span className="text-rose-600 font-semibold">Detractors {enps.detractorPct}%</span>
                          </div>
                          <div className="h-3 rounded-full overflow-hidden flex bg-muted">
                            <div className="bg-emerald-600" style={{ width: `${enps.promoterPct}%` }} />
                            <div className="bg-amber-500" style={{ width: `${enps.passivePct}%` }} />
                            <div className="bg-rose-600" style={{ width: `${enps.detractorPct}%` }} />
                          </div>
                        </div>
                      )}

                      {heatmap.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">Launch an eNPS survey to see live department sentiment.</p>
                      ) : (
                        <div className="overflow-x-auto border border-border/80 rounded-lg">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-border/80">
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Department</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Responses</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">eNPS</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Pulse Avg</th>
                              </tr>
                            </thead>
                            <tbody>
                              {heatmap.map((row) => (
                                <tr key={row.departmentId} className="border-b border-border/60 hover:bg-muted/40">
                                  <td className="p-2.5 font-medium text-foreground">{row.departmentName}</td>
                                  <td className="p-2.5 text-right">{row.responseCount}</td>
                                  <td className="p-2.5 text-right">
                                    {row.anonymityProtected ? (
                                      <Badge variant="soft">Masked (&lt;3)</Badge>
                                    ) : (
                                      <Badge variant={(row.enpsScore ?? 0) >= 20 ? "success" : "warning"}>
                                        {row.enpsScore != null ? (row.enpsScore >= 0 ? `+${row.enpsScore}` : row.enpsScore) : "—"}
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-right font-semibold">
                                    {row.anonymityProtected ? "—" : row.avgSentiment != null ? `${row.avgSentiment} / 5` : "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Active &amp; Past Surveys</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {surveys.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">No surveys launched yet.</p>
                      ) : (
                        surveys.map((s) => (
                          <div key={s.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-sm text-foreground">{s.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {String(s.surveyType || "").toUpperCase()} • {s._count?.responses || 0} response(s)
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={s.status === "active" ? "success" : "soft"}>{s.status}</Badge>
                              <Button
                                size="xs"
                                variant="outline"
                                disabled={toggleSurveyMut.isPending}
                                onClick={() =>
                                  toggleSurveyMut.mutate({
                                    id: s.id,
                                    status: s.status === "active" ? "closed" : "active",
                                  })
                                }
                              >
                                {s.status === "active" ? "Close" : "Reopen"}
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                      {anonymousComments.length > 0 && (
                        <div className="pt-3 border-t border-border/60 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase">Anonymous Verbatim Feedback</p>
                          {anonymousComments.slice(0, 5).map((c) => (
                            <div key={c.id} className="p-2.5 rounded-lg bg-muted/40 text-xs">
                              <p className="text-foreground">&ldquo;{c.comment}&rdquo;</p>
                              <p className="text-[10px] text-muted-foreground mt-1">{c.departmentName} • eNPS {c.enpsScore ?? "—"}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {activeTab === "polls" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {polls.length === 0 ? (
                    <Card className="md:col-span-2 border border-border/80 rounded-xl bg-card shadow-xs">
                      <CardContent className="p-8 text-center text-muted-foreground text-sm">
                        No polls created yet. Click &ldquo;New Poll&rdquo; to gather instant team feedback.
                      </CardContent>
                    </Card>
                  ) : (
                    polls.map((poll) => (
                      <Card key={poll.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2">
                            <CardTitle className="text-sm font-semibold">{poll.question}</CardTitle>
                            <Badge variant="soft">{poll.totalVotes} vote(s)</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {(poll.options || []).map((opt: any) => (
                            <div key={opt.id} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span>{opt.label}</span>
                                <span className="font-semibold">{opt.pct}% ({opt.votes})</span>
                              </div>
                              <div className="h-2 rounded-full bg-muted overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${opt.pct}%` }} />
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}

              {activeTab === "kudos" && (
                <div className="space-y-4">
                  <HrKudosLeaderboardSection
                    kudos={kudos}
                    totalKudosPoints={stats.totalKudosPoints || 0}
                  />
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Recent Peer Kudos Recognitions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {kudos.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-6">No peer kudos awarded yet.</p>
                      ) : (
                        kudos.map((k) => (
                          <div key={k.id} className="p-3.5 rounded-lg border border-border/80 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {k.fromEmployee?.firstName} {k.fromEmployee?.lastName} → {k.toEmployee?.firstName} {k.toEmployee?.lastName}
                              </span>
                              <div className="flex gap-1.5">
                                <Badge variant="success">+{k.points} pts</Badge>
                                <Badge variant="purple">{k.coreValue}</Badge>
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground">{k.message}</p>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Upcoming Birthdays &amp; Work Anniversaries (30 Days)</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {celebrations.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">No upcoming birthdays or anniversaries in the next 30 days.</p>
                      ) : (
                        celebrations.slice(0, 12).map((c, idx) => (
                          <div key={`${c.employeeId}-${c.type}-${idx}`} className="p-2.5 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-semibold text-foreground">{c.employeeName}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {c.type === "birthday"
                                  ? "Birthday"
                                  : `${c.yearsCompleted}-Year Work Anniversary`}{" "}
                                • {c.eventDate}
                              </p>
                            </div>
                            <Badge variant={c.daysAway === 0 ? "success" : "info"}>
                              {c.daysAway === 0 ? "Today" : `In ${c.daysAway}d`}
                            </Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                  </div>
                </div>
              )}

              {activeTab === "social" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-base font-semibold">Company Social Wall &amp; Moderation Queue</CardTitle>
                        <CardDescription className="text-xs">
                          Review employee wall posts, pin key announcements, or remove inappropriate content with full audit logging.
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="text"
                          value={socialSearch}
                          onChange={(e) => setSocialSearch(e.target.value)}
                          placeholder="Search author or post..."
                          className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs w-48"
                        />
                        <select
                          value={socialTypeFilter}
                          onChange={(e) => setSocialTypeFilter(e.target.value)}
                          className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
                        >
                          <option value="all">All Post Types</option>
                          <option value="update">Updates</option>
                          <option value="kudos_spotlight">Kudos Spotlights</option>
                          <option value="announcement">Announcements</option>
                          <option value="celebration">Celebrations</option>
                        </select>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {filteredSocialPosts.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">
                        No employee social wall posts match the current filter.
                      </p>
                    ) : (
                      filteredSocialPosts.map((post: any) => {
                        const authorName = post.author
                          ? `${post.author.firstName || ""} ${post.author.lastName || ""}`.trim()
                          : "Employee";
                        const tags: string[] = Array.isArray(post.tagsJson) ? post.tagsJson : [];
                        return (
                          <div
                            key={post.id}
                            className="p-4 rounded-xl border border-border/80 bg-background/60 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                          >
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-foreground">{authorName}</span>
                                {post.author?.employeeCode && (
                                  <span className="text-[11px] text-muted-foreground">({post.author.employeeCode})</span>
                                )}
                                {post.author?.department?.name && (
                                  <Badge variant="soft" className="text-[10px]">
                                    {post.author.department.name}
                                  </Badge>
                                )}
                                <Badge variant="outline" className="text-[10px] capitalize">
                                  {String(post.postType || "update").replace(/_/g, " ")}
                                </Badge>
                                {post.isPinned && (
                                  <Badge variant="success" className="text-[10px]">
                                    Pinned
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-foreground/90 whitespace-pre-line leading-relaxed">{post.content}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                                <span>{new Date(post.createdAt).toLocaleString()}</span>
                                <span>•</span>
                                <span>{Number(post.likesCount || 0)} like(s)</span>
                                {tags.map((tag, idx) => (
                                  <Badge key={`${post.id}-tag-${idx}`} variant="soft" className="text-[10px]">
                                    #{tag}
                                  </Badge>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                size="xs"
                                variant="outline"
                                disabled={pinPostMut.isPending}
                                onClick={() => pinPostMut.mutate({ id: post.id, isPinned: !post.isPinned })}
                              >
                                <i className="ph ph-push-pin mr-1" />
                                {post.isPinned ? "Unpin" : "Pin"}
                              </Button>
                              <Button
                                size="xs"
                                variant="outline"
                                className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                                disabled={deletePostMut.isPending}
                                onClick={async () => {
                                  if (await confirmAction("Remove this post from the Company Social Wall?")) {
                                    deletePostMut.mutate(post.id);
                                  }
                                }}
                              >
                                <i className="ph ph-trash mr-1" />
                                Remove
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "rewards" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Reward Catalog</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {rewards.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">Add vouchers, time-off perks, or company swag above.</p>
                      ) : (
                        rewards.map((r) => (
                          <div key={r.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between">
                            <div>
                              <p className="text-sm font-semibold text-foreground">{r.title}</p>
                              <p className="text-[11px] text-muted-foreground capitalize">
                                {String(r.category || "").replace(/_/g, " ")} {r.stockCount != null ? `• ${r.stockCount} left` : ""}
                              </p>
                            </div>
                            <Badge variant="info">{r.pointsCost} pts</Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Employee Redemption Fulfillment Queue</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {redemptions.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">No redemptions requested yet.</p>
                      ) : (
                        <div className="overflow-x-auto border border-border/80 rounded-lg">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-border/80">
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Employee</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Reward</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {redemptions.map((red) => (
                                <tr key={red.id} className="border-b border-border/60 hover:bg-muted/40">
                                  <td className="p-2.5 font-medium text-foreground">
                                    {red.employee?.firstName} {red.employee?.lastName}
                                  </td>
                                  <td className="p-2.5">
                                    <div>{red.rewardItem?.title}</div>
                                    <div className="text-[10px] text-muted-foreground">{red.pointsSpent} pts {red.fulfillmentCode ? `• ${red.fulfillmentCode}` : ""}</div>
                                  </td>
                                  <td className="p-2.5">
                                    <Badge variant={red.status === "fulfilled" ? "success" : red.status === "requested" ? "warning" : "soft"}>
                                      {red.status}
                                    </Badge>
                                  </td>
                                  <td className="p-2.5 text-right">
                                    {red.status === "requested" && (
                                      <div className="inline-flex items-center gap-1.5">
                                        <Button
                                          size="xs"
                                          variant="success"
                                          disabled={fulfillMut.isPending}
                                          onClick={() => fulfillMut.mutate({ id: red.id, status: "fulfilled" })}
                                        >
                                          Issue Voucher
                                        </Button>
                                        <Button
                                          size="xs"
                                          variant="outline"
                                          disabled={fulfillMut.isPending}
                                          onClick={() => fulfillMut.mutate({ id: red.id, status: "rejected" })}
                                        >
                                          Reject
                                        </Button>
                                      </div>
                                    )}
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
              )}
            </>
          )}
        </>
      )}

      {/* Launch Survey Modal */}
      <Dialog open={surveyOpen} onOpenChange={setSurveyOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Launch Anonymous eNPS / Pulse Survey</DialogTitle></DialogHeader>
          <form onSubmit={handleSurveySubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Survey Title *</label>
              <input
                required
                maxLength={180}
                value={surveyTitle}
                onChange={(e) => setSurveyTitle(e.target.value)}
                placeholder="Q4 2026 Workplace Pulse & eNPS"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Type</label>
              <select value={surveyType} onChange={(e) => setSurveyType(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="enps">eNPS + 3 Core Pulse Drivers</option>
                <option value="pulse">Manager Effectiveness Pulse</option>
                <option value="onboarding_pulse">New Joiner 30/60/90 Pulse</option>
                <option value="culture">Culture &amp; Belonging Survey</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={500}
                value={surveyDesc}
                onChange={(e) => setSurveyDesc(e.target.value)}
                placeholder="Takes 60 seconds. Responses are strictly k-anonymized."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSurveyOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!surveyTitle.trim() || createSurveyMut.isPending}>
                {createSurveyMut.isPending ? "Launching..." : "Launch Survey"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Launch Poll Modal */}
      <Dialog open={pollOpen} onOpenChange={setPollOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Launch Quick Company Poll</DialogTitle></DialogHeader>
          <form onSubmit={handlePollSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Poll Question *</label>
              <input
                required
                maxLength={240}
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Preferred format for next month's Town Hall?"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Options (one per line, minimum 2) *</label>
              <textarea
                required
                rows={4}
                value={pollOptionsText}
                onChange={(e) => setPollOptionsText(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPollOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!pollQuestion.trim() || createPollMut.isPending}>
                {createPollMut.isPending ? "Publishing..." : "Publish Poll"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Reward Item Modal */}
      <Dialog open={rewardOpen} onOpenChange={setRewardOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Reward Catalog Item</DialogTitle></DialogHeader>
          <form onSubmit={handleRewardSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Reward Name *</label>
              <input
                required
                maxLength={140}
                value={rewardTitle}
                onChange={(e) => setRewardTitle(e.target.value)}
                placeholder="INR 1,000 Amazon Pay Voucher"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">Category</label>
                <select value={rewardCategory} onChange={(e) => setRewardCategory(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
                  <option value="voucher">Gift Voucher</option>
                  <option value="time_off">Paid Day Off</option>
                  <option value="experience">Team Lunch</option>
                  <option value="merch">Company Swag</option>
                  <option value="learning">Learning Stipend</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Points Cost *</label>
                <input required type="number" min={10} step={1} value={rewardPoints} onChange={(e) => setRewardPoints(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Stock Qty</label>
                <input type="number" min={0} step={1} value={rewardStock} onChange={(e) => setRewardStock(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRewardOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!rewardTitle.trim() || createRewardMut.isPending}>
                {createRewardMut.isPending ? "Saving..." : "Save Reward"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
