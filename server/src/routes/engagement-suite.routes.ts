import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  computeDepartmentSentimentHeatmap,
  computeEmployeeKudosWallet,
  computeEnpsMetrics,
  computeUpcomingCelebrations,
} from "../services/engagement-engine.service";

const HR_ENGAGEMENT_ROLES = [
  "super_admin",
  "tenant_admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
];

function requireEngagementAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_ENGAGEMENT_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Tenant Admin role required." });
}

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  return db.employee.findFirst({
    where: {
      tenantId,
      OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])],
    },
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      position: true,
      departmentId: true,
    },
  });
}

function summarizePolls(polls: any[], myEmployeeId?: string) {
  return polls.map((poll) => {
    const options: Array<{ id: string; label: string }> = Array.isArray(poll.optionsJson) ? poll.optionsJson : [];
    const votes: any[] = Array.isArray(poll.votes) ? poll.votes : [];
    const totalVotes = votes.length;
    const counts = new Map<string, number>();
    let myVoteOptionId: string | null = null;
    for (const v of votes) {
      counts.set(v.optionId, (counts.get(v.optionId) || 0) + 1);
      if (myEmployeeId && v.employeeId === myEmployeeId) {
        myVoteOptionId = v.optionId;
      }
    }
    return {
      id: poll.id,
      question: poll.question,
      status: poll.status,
      isAnonymous: poll.isAnonymous,
      createdAt: poll.createdAt,
      totalVotes,
      myVoteOptionId,
      options: options.map((o) => {
        const c = counts.get(o.id) || 0;
        return {
          ...o,
          votes: c,
          pct: totalVotes > 0 ? Math.round((c / totalVotes) * 100) : 0,
        };
      }),
    };
  });
}

// =========================================================================
// HR ENGAGEMENT COMMAND CENTER (/api/hr/engagement)
// =========================================================================

export const hrEngagementRouter = Router();
hrEngagementRouter.use(requireAuth, resolveTenantContext, requireAddon("engagement-suite"), requireEngagementAdmin);

hrEngagementRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [surveys, responses, polls, kudos, rewards, redemptions, employees] = await Promise.all([
      db.engagementSurvey.findMany({
        where: { tenantId },
        include: { _count: { select: { responses: true } } },
        orderBy: { createdAt: "desc" },
      }),
      db.engagementSurveyResponse.findMany({
        where: { tenantId },
        include: { department: { select: { id: true, name: true } } },
        orderBy: { submittedAt: "desc" },
        take: 500,
      }),
      db.engagementPoll.findMany({
        where: { tenantId },
        include: { votes: { select: { optionId: true, employeeId: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.peerKudosTransaction.findMany({
        where: { tenantId },
        include: {
          fromEmployee: { select: { id: true, firstName: true, lastName: true } },
          toEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      db.rewardCatalogItem.findMany({
        where: { tenantId },
        orderBy: { pointsCost: "asc" },
      }),
      db.rewardRedemption.findMany({
        where: { tenantId },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          rewardItem: { select: { id: true, title: true, category: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, firstName: true, lastName: true, position: true, dateOfBirth: true, joinedAt: true },
        take: 500,
      }),
    ]);

    const enps = computeEnpsMetrics(responses.map((r: any) => r.enpsScore));
    const departmentHeatmap = computeDepartmentSentimentHeatmap(
      responses.map((r: any) => ({
        departmentId: r.departmentId,
        departmentName: r.department?.name || "General",
        enpsScore: r.enpsScore,
        sentimentScore: r.sentimentScore,
      })),
      3
    );
    const celebrations = computeUpcomingCelebrations(employees, new Date(), 30);

    // Strip employee identity for anonymous comments
    const anonymousComments = responses
      .filter((r: any) => r.comment && r.comment.trim())
      .slice(0, 20)
      .map((r: any) => ({
        id: r.id,
        departmentName: r.department?.name || "General",
        enpsScore: r.enpsScore,
        comment: r.comment,
        submittedAt: r.submittedAt,
      }));

    return res.json({
      enps,
      departmentHeatmap,
      anonymousComments,
      surveys,
      polls: summarizePolls(polls),
      kudos,
      rewards,
      redemptions,
      celebrations,
      stats: {
        activeSurveys: surveys.filter((s: any) => s.status === "active").length,
        activePolls: polls.filter((p: any) => p.status === "active").length,
        totalKudosPoints: kudos.reduce((s: number, k: any) => s + Number(k.points || 0), 0),
        pendingRedemptions: redemptions.filter((r: any) => r.status === "requested").length,
        upcomingCelebrations: celebrations.length,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load Engagement Command Center." });
  }
});

hrEngagementRouter.post("/surveys", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "HR";
    const db = getTenantDb();
    const {
      title,
      description,
      surveyType = "enps",
      isAnonymous = true,
      minAnonymityCount = 3,
      questionsJson,
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: "Survey title is required." });

    const defaultQuestions = [
      { id: "q1", prompt: "My manager provides clear, actionable feedback and supports my growth.", scale: 5 },
      { id: "q2", prompt: "I have the tools, clarity, and autonomy to do my best work.", scale: 5 },
      { id: "q3", prompt: "I feel recognized and valued for my contributions.", scale: 5 },
    ];

    const created = await db.engagementSurvey.create({
      data: {
        tenantId,
        title: String(title).trim(),
        description: description || null,
        surveyType,
        isAnonymous: Boolean(isAnonymous),
        minAnonymityCount: Math.max(1, Number(minAnonymityCount || 3)),
        status: "active",
        questionsJson: Array.isArray(questionsJson) && questionsJson.length > 0 ? questionsJson : defaultQuestions,
        startsAt: new Date(),
        createdBy: actor,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to launch survey." });
  }
});

hrEngagementRouter.patch("/surveys/:id/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { status } = req.body;
    if (!["draft", "active", "closed"].includes(status)) {
      return res.status(400).json({ error: "Invalid survey status." });
    }
    const updated = await db.engagementSurvey.updateMany({
      where: { id: req.params.id, tenantId },
      data: { status, ...(status === "closed" ? { endsAt: new Date() } : {}) },
    });
    return res.json({ updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update survey status." });
  }
});

hrEngagementRouter.post("/polls", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "HR";
    const db = getTenantDb();
    const { question, options, isAnonymous = true } = req.body;
    const cleaned = (Array.isArray(options) ? options : [])
      .map((label: any, idx: number) => ({ id: `opt_${idx + 1}`, label: String(label || "").trim() }))
      .filter((o) => o.label.length > 0);
    if (!question?.trim() || cleaned.length < 2) {
      return res.status(400).json({ error: "Poll question and at least 2 options are required." });
    }

    const created = await db.engagementPoll.create({
      data: {
        tenantId,
        question: String(question).trim(),
        optionsJson: cleaned,
        isAnonymous: Boolean(isAnonymous),
        status: "active",
        createdBy: actor,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create poll." });
  }
});

hrEngagementRouter.post("/rewards", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { title, description, category = "voucher", pointsCost, stockCount } = req.body;
    if (!title?.trim() || !Number(pointsCost)) {
      return res.status(400).json({ error: "Reward title and points cost are required." });
    }
    const created = await db.rewardCatalogItem.create({
      data: {
        tenantId,
        title: String(title).trim(),
        description: description || null,
        category,
        pointsCost: Math.max(10, Number(pointsCost)),
        stockCount: stockCount != null && stockCount !== "" ? Number(stockCount) : null,
        isActive: true,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add reward catalog item." });
  }
});

hrEngagementRouter.post("/redemptions/:id/fulfill", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "HR";
    const db = getTenantDb();
    const { status = "fulfilled", fulfillmentCode } = req.body;
    if (!["fulfilled", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Status must be fulfilled or rejected." });
    }
    const code =
      status === "fulfilled"
        ? fulfillmentCode || `VCHR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`
        : null;
    const updated = await db.rewardRedemption.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        status,
        fulfillmentCode: code,
        fulfilledBy: actor,
        fulfilledAt: new Date(),
      },
    });
    return res.json({ updatedCount: updated.count, fulfillmentCode: code });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update redemption." });
  }
});

// =========================================================================
// EMPLOYEE ENGAGEMENT, SOCIAL WALL, KUDOS & REWARDS HUB (/api/me/engagement)
// =========================================================================

export const meEngagementRouter = Router();
meEngagementRouter.use(requireAuth, resolveTenantContext, requireAddon("engagement-suite"));

meEngagementRouter.get("/hub", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) {
      return res.json({
        employee: null,
        wallet: computeEmployeeKudosWallet({ receivedPoints: [], spentPoints: [], givenThisMonthPoints: [] }),
        pendingSurveys: [],
        activePolls: [],
        socialPosts: [],
        kudosFeed: [],
        celebrations: [],
        rewards: [],
        myRedemptions: [],
        colleagues: [],
      });
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [
      activeSurveys,
      myResponses,
      activePolls,
      socialPosts,
      kudosFeed,
      myReceivedKudos,
      myGivenThisMonth,
      myRedemptions,
      rewards,
      allEmployees,
    ] = await Promise.all([
      db.engagementSurvey.findMany({ where: { tenantId, status: "active" }, orderBy: { createdAt: "desc" } }),
      db.engagementSurveyResponse.findMany({ where: { tenantId, employeeId: emp.id }, select: { surveyId: true } }),
      db.engagementPoll.findMany({
        where: { tenantId, status: "active" },
        include: { votes: { select: { optionId: true, employeeId: true } } },
        orderBy: { createdAt: "desc" },
      }),
      db.socialWallPost.findMany({
        where: { tenantId },
        include: { author: { select: { id: true, firstName: true, lastName: true, position: true } } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 40,
      }),
      db.peerKudosTransaction.findMany({
        where: { tenantId, isPublic: true },
        include: {
          fromEmployee: { select: { id: true, firstName: true, lastName: true, position: true } },
          toEmployee: { select: { id: true, firstName: true, lastName: true, position: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.peerKudosTransaction.findMany({
        where: { tenantId, toEmployeeId: emp.id },
        select: { points: true },
      }),
      db.peerKudosTransaction.findMany({
        where: { tenantId, fromEmployeeId: emp.id, createdAt: { gte: monthStart } },
        select: { points: true },
      }),
      db.rewardRedemption.findMany({
        where: { tenantId, employeeId: emp.id },
        include: { rewardItem: { select: { id: true, title: true, category: true } } },
        orderBy: { createdAt: "desc" },
      }),
      db.rewardCatalogItem.findMany({
        where: { tenantId, isActive: true },
        orderBy: { pointsCost: "asc" },
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, firstName: true, lastName: true, position: true, dateOfBirth: true, joinedAt: true },
        orderBy: { firstName: "asc" },
        take: 300,
      }),
    ]);

    const answeredIds = new Set(myResponses.map((r: any) => r.surveyId));
    const pendingSurveys = activeSurveys.filter((s: any) => !answeredIds.has(s.id));

    const wallet = computeEmployeeKudosWallet({
      receivedPoints: myReceivedKudos.map((k: any) => k.points),
      spentPoints: myRedemptions
        .filter((r: any) => r.status !== "rejected")
        .map((r: any) => r.pointsSpent),
      givenThisMonthPoints: myGivenThisMonth.map((k: any) => k.points),
      monthlyAllowance: 200,
    });

    const celebrations = computeUpcomingCelebrations(allEmployees, new Date(), 30);

    return res.json({
      employee: emp,
      wallet,
      pendingSurveys,
      activePolls: summarizePolls(activePolls, emp.id),
      socialPosts,
      kudosFeed,
      celebrations,
      rewards,
      myRedemptions,
      colleagues: allEmployees.filter((c: any) => c.id !== emp.id),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load Engagement Hub." });
  }
});

meEngagementRouter.post("/surveys/:id/respond", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const survey = await db.engagementSurvey.findFirst({
      where: { id: req.params.id, tenantId, status: "active" },
    });
    if (!survey) return res.status(404).json({ error: "Active survey not found." });

    const { enpsScore, answers = {}, comment } = req.body;
    const numAnswers = Object.values(answers)
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
    const sentimentScore =
      numAnswers.length > 0
        ? Math.round((numAnswers.reduce((a, b) => a + b, 0) / numAnswers.length) * 100) / 100
        : null;

    const created = await db.engagementSurveyResponse.create({
      data: {
        tenantId,
        surveyId: survey.id,
        employeeId: emp.id,
        departmentId: emp.departmentId || null,
        enpsScore: enpsScore != null ? Math.min(10, Math.max(0, Number(enpsScore))) : null,
        sentimentScore,
        answersJson: answers,
        comment: comment?.trim() || null,
      },
    });
    return res.status(201).json({ id: created.id, message: "Thank you! Your response has been recorded." });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "You have already responded to this survey." });
    }
    return res.status(500).json({ error: err.message || "Failed to submit survey response." });
  }
});

meEngagementRouter.post("/polls/:id/vote", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const { optionId } = req.body;
    if (!optionId) return res.status(400).json({ error: "Poll option is required." });

    const vote = await db.engagementPollVote.upsert({
      where: { pollId_employeeId: { pollId: req.params.id, employeeId: emp.id } },
      create: { tenantId, pollId: req.params.id, employeeId: emp.id, optionId },
      update: { optionId, votedAt: new Date() },
    });
    return res.status(201).json(vote);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to record poll vote." });
  }
});

meEngagementRouter.post("/wall", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const { content, postType = "update", tags = [] } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: "Post content is required." });

    const post = await db.socialWallPost.create({
      data: {
        tenantId,
        authorEmployeeId: emp.id,
        postType,
        content: String(content).trim(),
        tagsJson: Array.isArray(tags) ? tags : [],
        likedByJson: [],
      },
      include: { author: { select: { id: true, firstName: true, lastName: true, position: true } } },
    });
    return res.status(201).json(post);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to publish post." });
  }
});

meEngagementRouter.post("/wall/:id/like", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const post = await db.socialWallPost.findFirst({ where: { id: req.params.id, tenantId } });
    if (!post) return res.status(404).json({ error: "Post not found." });

    const likedBy: string[] = Array.isArray(post.likedByJson) ? (post.likedByJson as string[]) : [];
    const nextLiked = likedBy.includes(emp.id)
      ? likedBy.filter((id) => id !== emp.id)
      : [...likedBy, emp.id];

    const updated = await db.socialWallPost.update({
      where: { id: post.id },
      data: { likedByJson: nextLiked, likesCount: nextLiked.length },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to toggle like." });
  }
});

meEngagementRouter.post("/kudos", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const { toEmployeeId, points = 25, coreValue = "Teamwork", message } = req.body;
    const pts = Math.min(100, Math.max(10, Number(points || 25)));
    if (!toEmployeeId || !message?.trim()) {
      return res.status(400).json({ error: "Recipient colleague and appreciation message are required." });
    }
    if (toEmployeeId === emp.id) {
      return res.status(400).json({ error: "You cannot award peer kudos points to yourself." });
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const given = await db.peerKudosTransaction.findMany({
      where: { tenantId, fromEmployeeId: emp.id, createdAt: { gte: monthStart } },
      select: { points: true },
    });
    const usedThisMonth = given.reduce((s: number, g: any) => s + Number(g.points || 0), 0);
    if (usedThisMonth + pts > 200) {
      return res.status(400).json({
        error: `Monthly kudos allowance exceeded (${200 - usedThisMonth} points remaining this month).`,
      });
    }

    const kudos = await db.peerKudosTransaction.create({
      data: {
        tenantId,
        fromEmployeeId: emp.id,
        toEmployeeId,
        points: pts,
        coreValue,
        message: String(message).trim(),
        isPublic: true,
      },
      include: {
        fromEmployee: { select: { id: true, firstName: true, lastName: true } },
        toEmployee: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    // Spotlight kudos on the Company Social Wall automatically
    await db.socialWallPost
      .create({
        data: {
          tenantId,
          authorEmployeeId: emp.id,
          postType: "kudos_spotlight",
          content: `Awarded +${pts} Kudos Points (${coreValue}) to ${kudos.toEmployee.firstName} ${kudos.toEmployee.lastName}: "${kudos.message}"`,
          tagsJson: [coreValue, "Kudos"],
          likedByJson: [],
        },
      })
      .catch(() => {});

    return res.status(201).json(kudos);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to send peer kudos." });
  }
});

meEngagementRouter.post("/rewards/:itemId/redeem", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const item = await db.rewardCatalogItem.findFirst({
      where: { id: req.params.itemId, tenantId, isActive: true },
    });
    if (!item) return res.status(404).json({ error: "Reward item not found." });
    if (item.stockCount !== null && item.stockCount <= 0) {
      return res.status(400).json({ error: "This reward is currently out of stock." });
    }

    const [received, spent] = await Promise.all([
      db.peerKudosTransaction.findMany({ where: { tenantId, toEmployeeId: emp.id }, select: { points: true } }),
      db.rewardRedemption.findMany({
        where: { tenantId, employeeId: emp.id, status: { not: "rejected" } },
        select: { pointsSpent: true },
      }),
    ]);

    const wallet = computeEmployeeKudosWallet({
      receivedPoints: received.map((r: any) => r.points),
      spentPoints: spent.map((s: any) => s.pointsSpent),
      givenThisMonthPoints: [],
    });

    if (wallet.availableBalance < item.pointsCost) {
      return res.status(400).json({
        error: `Insufficient Kudos points (${wallet.availableBalance} available vs ${item.pointsCost} required).`,
      });
    }

    const redemption = await db.rewardRedemption.create({
      data: {
        tenantId,
        employeeId: emp.id,
        rewardItemId: item.id,
        pointsSpent: item.pointsCost,
        status: "requested",
      },
      include: { rewardItem: { select: { title: true, category: true } } },
    });

    if (item.stockCount !== null) {
      await db.rewardCatalogItem.update({
        where: { id: item.id },
        data: { stockCount: Math.max(0, item.stockCount - 1) },
      });
    }

    return res.status(201).json(redemption);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to redeem reward." });
  }
});
