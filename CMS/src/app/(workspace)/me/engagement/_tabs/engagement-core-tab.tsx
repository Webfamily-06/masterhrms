"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { AddonLockedBanner } from "@/components/addon-not-installed";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  MeKudosWalletTrophyBar,
  MeRewardsTierTimelineSection,
} from "@/components/trophy/hrms-trophy-widgets";

type TabId = "wall" | "surveys" | "kudos" | "rewards";

const CORE_VALUES = ["Teamwork", "Ownership", "Customer First", "Innovation", "Integrity"];

export default function MeEngagementHubPage({
  initialSection = "wall",
}: {
  initialSection?: "wall" | "surveys";
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>(initialSection);

  useEffect(() => {
    setActiveTab(initialSection);
  }, [initialSection]);

  // Social wall post state
  const [postContent, setPostContent] = useState("");

  // Kudos form state
  const [kudosToId, setKudosToId] = useState("");
  const [kudosPoints, setKudosPoints] = useState("25");
  const [kudosValue, setKudosValue] = useState("Teamwork");
  const [kudosMessage, setKudosMessage] = useState("");

  // Active survey dialog state
  const [activeSurvey, setActiveSurvey] = useState<any>(null);
  const [enpsScore, setEnpsScore] = useState<number>(9);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, number>>({});
  const [surveyComment, setSurveyComment] = useState("");

  const { data: hubRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-engagement-hub"],
    queryFn: async () => {
      const res: any = await api.get("/me/engagement/hub");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const wallet = hubRes?.wallet || { availableBalance: 0, totalEarned: 0, remainingMonthlyAllowance: 200, monthlyAllowance: 200 };
  const pendingSurveys: any[] = Array.isArray(hubRes?.pendingSurveys) ? hubRes.pendingSurveys : [];
  const activePolls: any[] = Array.isArray(hubRes?.activePolls) ? hubRes.activePolls : [];
  const socialPosts: any[] = Array.isArray(hubRes?.socialPosts) ? hubRes.socialPosts : [];
  const celebrations: any[] = Array.isArray(hubRes?.celebrations) ? hubRes.celebrations : [];
  const rewards: any[] = Array.isArray(hubRes?.rewards) ? hubRes.rewards : [];
  const myRedemptions: any[] = Array.isArray(hubRes?.myRedemptions) ? hubRes.myRedemptions : [];
  const colleagues: any[] = Array.isArray(hubRes?.colleagues) ? hubRes.colleagues : [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["me-engagement-hub"] });
  };

  const postWallMut = useMutation({
    mutationFn: async () => api.post("/me/engagement/wall", { content: postContent }),
    onSuccess: () => {
      toast.success("Posted to company social wall.");
      setPostContent("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to publish post."),
  });

  const likeMut = useMutation({
    mutationFn: async (id: string) => api.post(`/me/engagement/wall/${id}/like`, {}),
    onSuccess: () => invalidate(),
  });

  const voteMut = useMutation({
    mutationFn: async ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      api.post(`/me/engagement/polls/${pollId}/vote`, { optionId }),
    onSuccess: () => {
      toast.success("Vote recorded.");
      invalidate();
    },
  });

  const respondSurveyMut = useMutation({
    mutationFn: async () =>
      api.post(`/me/engagement/surveys/${activeSurvey.id}/respond`, {
        enpsScore,
        answers: surveyAnswers,
        comment: surveyComment,
      }),
    onSuccess: () => {
      toast.success("Anonymous survey response submitted. Thank you!");
      setActiveSurvey(null);
      setSurveyAnswers({});
      setSurveyComment("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit survey."),
  });

  const sendKudosMut = useMutation({
    mutationFn: async () =>
      api.post("/me/engagement/kudos", {
        toEmployeeId: kudosToId,
        points: Number(kudosPoints),
        coreValue: kudosValue,
        message: kudosMessage,
      }),
    onSuccess: () => {
      toast.success(`Awarded +${kudosPoints} Kudos Points!`);
      setKudosToId("");
      setKudosMessage("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send kudos."),
  });

  const redeemMut = useMutation({
    mutationFn: async (itemId: string) => api.post(`/me/engagement/rewards/${itemId}/redeem`, {}),
    onSuccess: () => {
      toast.success("Reward redemption requested! HR will issue your voucher shortly.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to redeem reward."),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Engagement, Social Wall & Peer Kudos"
        description="Celebrate colleagues, share peer kudos points, answer anonymous pulse surveys, vote in company polls, and redeem rewards."
      />

      {addonLocked ? (
        <AddonLockedBanner addonSlug="engagement-suite" addonLabel="Engagement Suite" />
      ) : (
        <>
          {/* Wallet & Quick Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">My Kudos Wallet</p>
                  <p className="text-2xl font-bold text-primary mt-1">{wallet.availableBalance} pts</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{wallet.totalEarned} lifetime earned</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-coins text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Monthly Giving Left</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">{wallet.remainingMonthlyAllowance} pts</p>
                  <p className="text-xs text-muted-foreground mt-0.5">of {wallet.monthlyAllowance} monthly allowance</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-hands-clapping text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Surveys &amp; Polls</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{pendingSurveys.length + activePolls.length}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{pendingSurveys.length} awaiting response</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-chat-teardrop-text text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Upcoming Celebrations</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{celebrations.length}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Birthdays &amp; anniversaries</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-confetti text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "wall", label: "Social Wall & Celebrations", icon: "ph-chats-teardrop" },
                { id: "surveys", label: "Surveys & Polls", icon: "ph-clipboard-text" },
                { id: "kudos", label: "Give Peer Kudos", icon: "ph-hands-clapping" },
                { id: "rewards", label: "Rewards Store", icon: "ph-gift" },
              ] as const
            ).map((t) => (
              <Button key={t.id} size="sm" variant={activeTab === t.id ? "primary" : "ghost"} onClick={() => setActiveTab(t.id)}>
                <i className={`ph ${t.icon} mr-1.5`} />
                {t.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground text-sm">Loading engagement hub...</CardContent>
            </Card>
          ) : (
            <>
              {activeTab === "wall" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 space-y-4">
                    <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                      <CardContent className="p-4 space-y-3">
                        <textarea
                          rows={2}
                          value={postContent}
                          onChange={(e) => setPostContent(e.target.value)}
                          placeholder="Share a team win, project launch, or appreciation note..."
                          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                        />
                        <div className="flex justify-end">
                          <Button size="sm" variant="primary" disabled={!postContent.trim() || postWallMut.isPending} onClick={() => postWallMut.mutate()}>
                            <i className="ph ph-paper-plane-right mr-1.5" />
                            Post to Wall
                          </Button>
                        </div>
                      </CardContent>
                    </Card>

                    {socialPosts.length === 0 ? (
                      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                        <CardContent className="p-8 text-center text-muted-foreground text-sm">
                          Be the first to share an update or award peer kudos!
                        </CardContent>
                      </Card>
                    ) : (
                      socialPosts.map((p) => (
                        <Card key={p.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                          <CardContent className="p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-sm text-foreground">
                                  {p.author?.firstName} {p.author?.lastName}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {p.author?.position || "Team Member"} • {new Date(p.createdAt).toLocaleString("en-IN")}
                                </p>
                              </div>
                              {p.postType === "kudos_spotlight" && <Badge variant="success">Kudos Spotlight</Badge>}
                            </div>
                            <p className="text-sm text-foreground leading-relaxed">{p.content}</p>
                            <div className="pt-2 border-t border-border/60 flex items-center gap-3">
                              <Button size="xs" variant="ghost" onClick={() => likeMut.mutate(p.id)}>
                                <i className="ph ph-thumbs-up mr-1" />
                                Appreciate ({p.likesCount || 0})
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>

                  <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs h-fit">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Birthdays &amp; Anniversaries</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {celebrations.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No upcoming milestones in the next 30 days.</p>
                      ) : (
                        celebrations.slice(0, 10).map((c, i) => (
                          <div key={`${c.employeeId}-${i}`} className="p-2.5 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-semibold text-foreground">{c.employeeName}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {c.type === "birthday" ? "Birthday" : `${c.yearsCompleted} Yr Anniversary`} • {c.eventDate}
                              </p>
                            </div>
                            <Badge variant={c.daysAway === 0 ? "success" : "soft"}>
                              {c.daysAway === 0 ? "Today" : `${c.daysAway}d`}
                            </Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {activeTab === "surveys" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Open Anonymous Pulse Surveys</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {pendingSurveys.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-4 text-center">You are all caught up on pulse surveys.</p>
                      ) : (
                        pendingSurveys.map((s) => (
                          <div key={s.id} className="p-3.5 rounded-lg border border-border/80 flex items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-sm text-foreground">{s.title}</p>
                              <p className="text-xs text-muted-foreground">{s.description || "Anonymous workplace pulse"}</p>
                            </div>
                            <Button
                              size="xs"
                              variant="primary"
                              onClick={() => {
                                setActiveSurvey(s);
                                setEnpsScore(9);
                                setSurveyAnswers({});
                                setSurveyComment("");
                              }}
                            >
                              Take Survey
                            </Button>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Active Company Polls</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {activePolls.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-4 text-center">No active polls right now.</p>
                      ) : (
                        activePolls.map((poll) => (
                          <div key={poll.id} className="p-3.5 rounded-lg border border-border/80 space-y-2.5">
                            <p className="font-semibold text-sm text-foreground">{poll.question}</p>
                            {(poll.options || []).map((opt: any) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => voteMut.mutate({ pollId: poll.id, optionId: opt.id })}
                                className={`w-full text-left p-2 rounded-lg border text-xs transition-colors ${
                                  poll.myVoteOptionId === opt.id
                                    ? "border-primary bg-primary/10 font-semibold"
                                    : "border-border hover:bg-muted/40"
                                }`}
                              >
                                <div className="flex justify-between">
                                  <span>{opt.label}</span>
                                  <span>{opt.pct}%</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {activeTab === "kudos" && (
                <div className="space-y-4">
                  <MeKudosWalletTrophyBar
                    availableBalance={wallet.availableBalance}
                    totalEarned={wallet.totalEarned}
                  />
                  <Card className="max-w-2xl border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Award Peer Kudos Points</CardTitle>
                    <CardDescription className="text-xs">
                      You have <strong>{wallet.remainingMonthlyAllowance}</strong> kudos points left to award this month.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-xs font-medium block mb-1">Recognize Colleague</label>
                      <select value={kudosToId} onChange={(e) => setKudosToId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                        <option value="">Select colleague...</option>
                        {colleagues.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.firstName} {c.lastName} {c.position ? `(${c.position})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium block mb-1">Points</label>
                        <select value={kudosPoints} onChange={(e) => setKudosPoints(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                          <option value="25">+25 Points (Great Job)</option>
                          <option value="50">+50 Points (Above &amp; Beyond)</option>
                          <option value="100">+100 Points (Game Changer)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium block mb-1">Core Value</label>
                        <select value={kudosValue} onChange={(e) => setKudosValue(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                          {CORE_VALUES.map((v) => (
                            <option key={v} value={v}>{v}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-medium block mb-1">Appreciation Message</label>
                      <textarea rows={3} value={kudosMessage} onChange={(e) => setKudosMessage(e.target.value)} placeholder="Thank you for stepping up to unblock the payroll cutover!" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                    </div>
                    <Button variant="primary" disabled={!kudosToId || !kudosMessage.trim() || sendKudosMut.isPending} onClick={() => sendKudosMut.mutate()}>
                      <i className="ph ph-hands-clapping mr-1.5" />
                      Send +{kudosPoints} Kudos Points
                    </Button>
                  </CardContent>
                </Card>
                </div>
              )}

              {activeTab === "rewards" && (
                <div>
                  <MeRewardsTierTimelineSection
                    availableBalance={wallet.availableBalance}
                    rewards={rewards}
                    redemptions={myRedemptions}
                  />
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {rewards.length === 0 ? (
                      <Card className="sm:col-span-2 border border-border/80 rounded-xl bg-card shadow-xs">
                        <CardContent className="p-8 text-center text-muted-foreground text-sm">
                          HR hasn&apos;t added rewards to the catalog yet.
                        </CardContent>
                      </Card>
                    ) : (
                      rewards.map((item) => (
                        <Card key={item.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                          <CardContent className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold text-sm text-foreground">{item.title}</p>
                                <p className="text-xs text-muted-foreground capitalize">{item.category}</p>
                              </div>
                              <Badge variant="info">{item.pointsCost} pts</Badge>
                            </div>
                            <Button
                              size="sm"
                              variant="primary"
                              className="w-full"
                              disabled={wallet.availableBalance < item.pointsCost || redeemMut.isPending}
                              onClick={() => redeemMut.mutate(item.id)}
                            >
                              {wallet.availableBalance >= item.pointsCost ? "Redeem Now" : `Need ${item.pointsCost - wallet.availableBalance} more pts`}
                            </Button>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>

                  <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs h-fit">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">My Redemptions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {myRedemptions.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No rewards redeemed yet.</p>
                      ) : (
                        myRedemptions.map((r) => (
                          <div key={r.id} className="p-3 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-semibold text-foreground">{r.rewardItem?.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {r.pointsSpent} pts {r.fulfillmentCode ? `• Code: ${r.fulfillmentCode}` : ""}
                              </p>
                            </div>
                            <Badge variant={r.status === "fulfilled" ? "success" : "warning"}>{r.status}</Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Take Survey Dialog */}
      <Dialog open={Boolean(activeSurvey)} onOpenChange={(open) => !open && setActiveSurvey(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{activeSurvey?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold block mb-2">
                How likely are you to recommend working here to a friend? (0–10 eNPS)
              </label>
              {/* M-P2-04: responsive wrapping grid + >=44px mobile touch targets prevents 390px overflow */}
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-11 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnpsScore(n)}
                    className={`min-h-[44px] sm:min-h-[36px] rounded-md text-xs font-semibold border transition-colors ${
                      enpsScore === n ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {Array.isArray(activeSurvey?.questionsJson) &&
              activeSurvey.questionsJson.map((q: any) => (
                <div key={q.id} className="space-y-1.5">
                  <p className="text-xs font-medium text-foreground">{q.prompt}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <button
                        key={rating}
                        type="button"
                        onClick={() => setSurveyAnswers((prev) => ({ ...prev, [q.id]: rating }))}
                        className={`min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] px-3 py-1 rounded-md border text-xs font-medium transition-colors ${
                          surveyAnswers[q.id] === rating
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border hover:bg-muted"
                        }`}
                      >
                        {rating}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

            <div>
              <label className="text-xs font-medium block mb-1">Anonymous Suggestion (Optional)</label>
              <textarea
                rows={2}
                value={surveyComment}
                onChange={(e) => setSurveyComment(e.target.value)}
                placeholder="Share constructive ideas openly..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveSurvey(null)}>Cancel</Button>
            <Button variant="primary" disabled={respondSurveyMut.isPending} onClick={() => respondSurveyMut.mutate()}>
              Submit Anonymously
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
