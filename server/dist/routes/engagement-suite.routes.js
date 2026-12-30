"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.meEngagementRouter = exports.hrEngagementRouter = void 0;
exports.invalidateMeEngagementHubCache = invalidateMeEngagementHubCache;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const audit_service_1 = require("../services/audit.service");
const engagement_engine_service_1 = require("../services/engagement-engine.service");
const HR_ENGAGEMENT_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
];
const VALID_SURVEY_TYPES = ["enps", "pulse", "onboarding", "onboarding_pulse", "exit", "culture"];
const VALID_REWARD_CATEGORIES = ["voucher", "perk", "time_off", "merch", "experience", "learning"];
function requireEngagementAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_ENGAGEMENT_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Tenant Admin role required." });
}
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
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
function summarizePolls(polls, myEmployeeId) {
    return polls.map((poll) => {
        const options = Array.isArray(poll.optionsJson) ? poll.optionsJson : [];
        const votes = Array.isArray(poll.votes) ? poll.votes : [];
        const totalVotes = votes.length;
        const counts = new Map();
        let myVoteOptionId = null;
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
exports.hrEngagementRouter = (0, express_1.Router)();
exports.hrEngagementRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("engagement-suite"), requireEngagementAdmin);
exports.hrEngagementRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [surveys, responses, polls, kudos, rewards, redemptions, employees, socialPosts] = await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (engagementSurvey) totals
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
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (rewardCatalogItem) totals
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
            db.socialWallPost.findMany({
                where: { tenantId },
                include: {
                    author: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            position: true,
                            department: { select: { id: true, name: true } },
                        },
                    },
                },
                orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
                take: 50,
            }),
        ]);
        const enps = (0, engagement_engine_service_1.computeEnpsMetrics)(responses.map((r) => r.enpsScore));
        const departmentHeatmap = (0, engagement_engine_service_1.computeDepartmentSentimentHeatmap)(responses.map((r) => ({
            departmentId: r.departmentId,
            departmentName: r.department?.name || "General",
            enpsScore: r.enpsScore,
            sentimentScore: r.sentimentScore,
        })), 3);
        const celebrations = (0, engagement_engine_service_1.computeUpcomingCelebrations)(employees, new Date(), 30);
        // Strip employee identity AND mask department for k-anonymity (< 3 responses in department)
        const deptResponseCounts = new Map();
        for (const r of responses) {
            const key = r.department?.name || "General";
            deptResponseCounts.set(key, (deptResponseCounts.get(key) || 0) + 1);
        }
        const anonymousComments = responses
            .filter((r) => r.comment && r.comment.trim())
            .slice(0, 20)
            .map((r) => {
            const deptName = r.department?.name || "General";
            const isMasked = (deptResponseCounts.get(deptName) || 0) < 3;
            return {
                id: r.id,
                departmentName: isMasked ? "Anonymous Team (k<3)" : deptName,
                enpsScore: r.enpsScore,
                comment: r.comment,
                submittedAt: r.submittedAt,
            };
        });
        return res.json({
            enps,
            departmentHeatmap,
            anonymousComments,
            surveys,
            polls: summarizePolls(polls),
            kudos,
            socialPosts,
            rewards,
            redemptions,
            celebrations,
            stats: {
                activeSurveys: surveys.filter((s) => s.status === "active").length,
                activePolls: polls.filter((p) => p.status === "active").length,
                totalKudosPoints: kudos.reduce((s, k) => s + Number(k.points || 0), 0),
                pendingRedemptions: redemptions.filter((r) => r.status === "requested").length,
                upcomingCelebrations: celebrations.length,
                socialPostsCount: socialPosts.length,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Engagement Command Center." });
    }
});
exports.hrEngagementRouter.post("/surveys", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { title, description, surveyType = "enps", isAnonymous = true, minAnonymityCount = 3, questionsJson, } = req.body;
        const cleanTitle = String(title || "").trim();
        if (!cleanTitle)
            return res.status(400).json({ error: "Survey title is required." });
        if (cleanTitle.length > 180)
            return res.status(400).json({ error: "Survey title must be 180 characters or fewer." });
        const parsedMinAnon = Math.round(Number(minAnonymityCount ?? 3));
        if (!Number.isFinite(parsedMinAnon) || parsedMinAnon < 1 || parsedMinAnon > 100) {
            return res.status(400).json({ error: "Minimum anonymity threshold must be an integer between 1 and 100." });
        }
        const defaultQuestions = [
            { id: "q1", prompt: "My manager provides clear, actionable feedback and supports my growth.", scale: 5 },
            { id: "q2", prompt: "I have the tools, clarity, and autonomy to do my best work.", scale: 5 },
            { id: "q3", prompt: "I feel recognized and valued for my contributions.", scale: 5 },
        ];
        const created = await db.engagementSurvey.create({
            data: {
                tenantId,
                title: cleanTitle,
                description: description ? String(description).trim() : null,
                surveyType: VALID_SURVEY_TYPES.includes(String(surveyType)) ? surveyType : "enps",
                isAnonymous: Boolean(isAnonymous),
                minAnonymityCount: parsedMinAnon,
                status: "active",
                questionsJson: Array.isArray(questionsJson) && questionsJson.length > 0 ? questionsJson : defaultQuestions,
                startsAt: new Date(),
                createdBy: actor,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to launch survey." });
    }
});
exports.hrEngagementRouter.patch("/surveys/:id/status", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { status } = req.body;
        if (!["draft", "active", "closed"].includes(status)) {
            return res.status(400).json({ error: "Invalid survey status." });
        }
        const updated = await db.engagementSurvey.updateMany({
            where: { id: req.params.id, tenantId },
            data: { status, ...(status === "closed" ? { endsAt: new Date() } : {}) },
        });
        return res.json({ updatedCount: updated.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update survey status." });
    }
});
exports.hrEngagementRouter.post("/polls", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { question, options, isAnonymous = true } = req.body;
        const cleaned = (Array.isArray(options) ? options : [])
            .map((label, idx) => ({ id: `opt_${idx + 1}`, label: String(label || "").trim() }))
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create poll." });
    }
});
exports.hrEngagementRouter.post("/rewards", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { title, description, category = "voucher", pointsCost, stockCount } = req.body;
        const cleanTitle = String(title || "").trim();
        const parsedPoints = Number(pointsCost);
        if (!cleanTitle || !Number.isInteger(parsedPoints) || parsedPoints < 10) {
            return res.status(400).json({ error: "Reward title and an integer points cost (at least 10) are required." });
        }
        let parsedStock = null;
        if (stockCount != null && stockCount !== "") {
            const s = Number(stockCount);
            if (!Number.isInteger(s) || s < 0) {
                return res.status(400).json({ error: "Stock count must be a non-negative integer." });
            }
            parsedStock = s;
        }
        const created = await db.rewardCatalogItem.create({
            data: {
                tenantId,
                title: cleanTitle,
                description: description ? String(description).trim() : null,
                category: VALID_REWARD_CATEGORIES.includes(String(category)) ? category : "voucher",
                pointsCost: parsedPoints,
                stockCount: parsedStock,
                isActive: true,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to add reward catalog item." });
    }
});
exports.hrEngagementRouter.post("/redemptions/:id/fulfill", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { status = "fulfilled", fulfillmentCode } = req.body;
        if (!["fulfilled", "rejected"].includes(status)) {
            return res.status(400).json({ error: "Status must be fulfilled or rejected." });
        }
        const existing = await db.rewardRedemption.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Reward redemption request not found." });
        }
        if (existing.status !== "requested") {
            return res.status(400).json({ error: `Redemption has already been ${existing.status}.` });
        }
        const code = status === "fulfilled"
            ? String(fulfillmentCode || "").trim() || `VCHR-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`
            : null;
        await db.rewardRedemption.update({
            where: { id: existing.id },
            data: {
                status,
                fulfillmentCode: code,
                fulfilledBy: actor,
                fulfilledAt: new Date(),
            },
        });
        // Restore stock when rejecting a redemption
        if (status === "rejected" && existing.rewardItemId) {
            await db.rewardCatalogItem
                .updateMany({
                where: { id: existing.rewardItemId, tenantId, stockCount: { not: null } },
                data: { stockCount: { increment: 1 } },
            })
                .catch(() => { });
        }
        return res.json({ updatedCount: 1, fulfillmentCode: code });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update redemption." });
    }
});
// ─── HR SOCIAL WALL VISIBILITY & MODERATION (M-P1-21) ────────────────────
const handleListHrSocialPosts = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const postType = req.query.postType ? String(req.query.postType).trim() : "";
        const search = req.query.search ? String(req.query.search).trim() : "";
        const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
        const where = { tenantId };
        if (postType && postType !== "all") {
            where.postType = postType;
        }
        if (search) {
            where.OR = [
                { content: { contains: search, mode: "insensitive" } },
                { author: { firstName: { contains: search, mode: "insensitive" } } },
                { author: { lastName: { contains: search, mode: "insensitive" } } },
            ];
        }
        const [posts, total] = await Promise.all([
            db.socialWallPost.findMany({
                where,
                include: {
                    author: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            position: true,
                            department: { select: { id: true, name: true } },
                        },
                    },
                },
                orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
                take: limit,
            }),
            db.socialWallPost.count({ where }),
        ]);
        return res.json({ success: true, posts, total });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load social wall posts." });
    }
};
exports.hrEngagementRouter.get("/posts", handleListHrSocialPosts);
exports.hrEngagementRouter.get("/feed", handleListHrSocialPosts);
exports.hrEngagementRouter.patch("/posts/:id/pin", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.socialWallPost.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Social wall post not found." });
        }
        const nextPinned = req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : !existing.isPinned;
        const updated = await db.socialWallPost.update({
            where: { id: existing.id },
            data: { isPinned: nextPinned },
            include: {
                author: {
                    select: {
                        id: true,
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        position: true,
                        department: { select: { id: true, name: true } },
                    },
                },
            },
        });
        invalidateMeEngagementHubCache(tenantId);
        return res.json({ success: true, post: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update pin status." });
    }
});
exports.hrEngagementRouter.delete("/posts/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.socialWallPost.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Social wall post not found." });
        }
        await db.socialWallPost.delete({ where: { id: existing.id } });
        invalidateMeEngagementHubCache(tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id,
            actorEmail: req.user?.email,
            action: "engagement.social_post.deleted",
            entityType: "SocialWallPost",
            entityId: existing.id,
            oldState: {
                authorEmployeeId: existing.authorEmployeeId,
                postType: existing.postType,
                content: String(existing.content || "").slice(0, 200),
            },
        }).catch(() => { });
        return res.json({ success: true, deletedId: existing.id, message: "Social wall post removed." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete social wall post." });
    }
});
// =========================================================================
// EMPLOYEE ENGAGEMENT, SOCIAL WALL, KUDOS & REWARDS HUB (/api/me/engagement)
// =========================================================================
exports.meEngagementRouter = (0, express_1.Router)();
exports.meEngagementRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("engagement-suite"));
const ME_ENGAGEMENT_HUB_CACHE_TTL_MS = 15_000;
const meEngagementHubCache = new Map();
function invalidateMeEngagementHubCache(tenantId, userId) {
    if (!tenantId && !userId) {
        const count = meEngagementHubCache.size;
        meEngagementHubCache.clear();
        return count;
    }
    let removed = 0;
    for (const [key, entry] of meEngagementHubCache.entries()) {
        const tMatch = !tenantId || entry.tenantId === tenantId;
        const uMatch = !userId || entry.userId === userId;
        if (tMatch && uMatch) {
            meEngagementHubCache.delete(key);
            removed++;
        }
    }
    return removed;
}
exports.meEngagementRouter.get("/hub", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = String(req.user?.userId || req.user?.id || req.user?.email || "");
        const cacheKey = `${tenantId}::${userId}`;
        const now = Date.now();
        const bypassCache = req.query.refresh === "true" || req.query.nocache === "1";
        if (!bypassCache && userId) {
            const cached = meEngagementHubCache.get(cacheKey);
            if (cached && cached.expiresAt > now) {
                return res.json(cached.payload);
            }
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp) {
            return res.json({
                employee: null,
                wallet: (0, engagement_engine_service_1.computeEmployeeKudosWallet)({ receivedPoints: [], spentPoints: [], givenThisMonthPoints: [] }),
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
        const hasAggregate = typeof db.peerKudosTransaction?.aggregate === "function";
        const [activeSurveys, myResponses, activePolls, socialPosts, kudosFeed, myReceivedKudosData, myGivenThisMonthData, myRedemptions, rewards, allEmployees,] = await Promise.all([
            db.engagementSurvey.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    surveyType: true,
                    isAnonymous: true,
                    status: true,
                    questionsJson: true,
                    startsAt: true,
                    endsAt: true,
                    createdAt: true,
                },
                orderBy: { createdAt: "desc" },
                take: 50,
            }),
            db.engagementSurveyResponse.findMany({
                where: { tenantId, employeeId: emp.id },
                select: { surveyId: true },
                take: 200,
            }),
            db.engagementPoll.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    question: true,
                    optionsJson: true,
                    isAnonymous: true,
                    status: true,
                    expiresAt: true,
                    createdAt: true,
                    votes: { select: { optionId: true, employeeId: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 30,
            }),
            db.socialWallPost.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    authorEmployeeId: true,
                    postType: true,
                    content: true,
                    tagsJson: true,
                    likedByJson: true,
                    likesCount: true,
                    isPinned: true,
                    createdAt: true,
                    author: { select: { id: true, firstName: true, lastName: true, position: true } },
                },
                orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
                take: 40,
            }),
            db.peerKudosTransaction.findMany({
                where: { tenantId, isPublic: true },
                select: {
                    id: true,
                    fromEmployeeId: true,
                    toEmployeeId: true,
                    points: true,
                    coreValue: true,
                    message: true,
                    isPublic: true,
                    createdAt: true,
                    fromEmployee: { select: { id: true, firstName: true, lastName: true, position: true } },
                    toEmployee: { select: { id: true, firstName: true, lastName: true, position: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 30,
            }),
            hasAggregate
                ? db.peerKudosTransaction.aggregate({
                    where: { tenantId, toEmployeeId: emp.id },
                    _sum: { points: true },
                })
                // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hub (peerKudosTransaction) totals
                : db.peerKudosTransaction.findMany({
                    where: { tenantId, toEmployeeId: emp.id },
                    select: { points: true },
                }),
            hasAggregate
                ? db.peerKudosTransaction.aggregate({
                    where: { tenantId, fromEmployeeId: emp.id, createdAt: { gte: monthStart } },
                    _sum: { points: true },
                })
                // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hub (peerKudosTransaction) totals
                : db.peerKudosTransaction.findMany({
                    where: { tenantId, fromEmployeeId: emp.id, createdAt: { gte: monthStart } },
                    select: { points: true },
                }),
            db.rewardRedemption.findMany({
                where: { tenantId, employeeId: emp.id },
                select: {
                    id: true,
                    rewardItemId: true,
                    pointsSpent: true,
                    status: true,
                    fulfillmentCode: true,
                    fulfilledAt: true,
                    createdAt: true,
                    rewardItem: { select: { id: true, title: true, category: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 50,
            }),
            db.rewardCatalogItem.findMany({
                where: { tenantId, isActive: true },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    category: true,
                    pointsCost: true,
                    stockCount: true,
                    isActive: true,
                },
                orderBy: { pointsCost: "asc" },
                take: 100,
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, firstName: true, lastName: true, position: true, dateOfBirth: true, joinedAt: true },
                orderBy: { firstName: "asc" },
                take: 250,
            }),
        ]);
        const answeredIds = new Set(myResponses.map((r) => r.surveyId));
        const pendingSurveys = activeSurveys.filter((s) => !answeredIds.has(s.id));
        const receivedPointsArr = Array.isArray(myReceivedKudosData)
            ? myReceivedKudosData.map((k) => Number(k.points || 0))
            : [Number(myReceivedKudosData?._sum?.points || 0)];
        const givenThisMonthArr = Array.isArray(myGivenThisMonthData)
            ? myGivenThisMonthData.map((k) => Number(k.points || 0))
            : [Number(myGivenThisMonthData?._sum?.points || 0)];
        const wallet = (0, engagement_engine_service_1.computeEmployeeKudosWallet)({
            receivedPoints: receivedPointsArr,
            spentPoints: myRedemptions
                .filter((r) => r.status !== "rejected")
                .map((r) => r.pointsSpent),
            givenThisMonthPoints: givenThisMonthArr,
            monthlyAllowance: 200,
        });
        const celebrations = (0, engagement_engine_service_1.computeUpcomingCelebrations)(allEmployees, new Date(), 30);
        const payload = {
            employee: emp,
            wallet,
            pendingSurveys,
            activePolls: summarizePolls(activePolls, emp.id),
            socialPosts,
            kudosFeed,
            celebrations,
            rewards,
            myRedemptions,
            colleagues: allEmployees.filter((c) => c.id !== emp.id),
        };
        if (userId) {
            if (meEngagementHubCache.size >= 500) {
                const oldestKey = meEngagementHubCache.keys().next().value;
                if (oldestKey !== undefined)
                    meEngagementHubCache.delete(oldestKey);
            }
            meEngagementHubCache.set(cacheKey, {
                tenantId,
                userId,
                payload,
                expiresAt: now + ME_ENGAGEMENT_HUB_CACHE_TTL_MS,
            });
        }
        return res.json(payload);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Engagement Hub." });
    }
});
exports.meEngagementRouter.post("/surveys/:id/respond", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const survey = await db.engagementSurvey.findFirst({
            where: { id: req.params.id, tenantId, status: "active" },
        });
        if (!survey)
            return res.status(404).json({ error: "Active survey not found." });
        const { enpsScore, answers = {}, comment } = req.body;
        const numAnswers = Object.values(answers)
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
        const sentimentScore = numAnswers.length > 0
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
        invalidateMeEngagementHubCache(tenantId);
        return res.status(201).json({ id: created.id, message: "Thank you! Your response has been recorded." });
    }
    catch (err) {
        if (err?.code === "P2002") {
            return res.status(409).json({ error: "You have already responded to this survey." });
        }
        return res.status(500).json({ error: err.message || "Failed to submit survey response." });
    }
});
exports.meEngagementRouter.post("/polls/:id/vote", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const { optionId } = req.body;
        if (!optionId)
            return res.status(400).json({ error: "Poll option is required." });
        const vote = await db.engagementPollVote.upsert({
            where: { pollId_employeeId: { pollId: req.params.id, employeeId: emp.id } },
            create: { tenantId, pollId: req.params.id, employeeId: emp.id, optionId },
            update: { optionId, votedAt: new Date() },
        });
        invalidateMeEngagementHubCache(tenantId);
        return res.status(201).json(vote);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to record poll vote." });
    }
});
exports.meEngagementRouter.post("/wall", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const { content, postType = "update", tags = [] } = req.body;
        if (!content?.trim())
            return res.status(400).json({ error: "Post content is required." });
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
        invalidateMeEngagementHubCache(tenantId);
        return res.status(201).json(post);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to publish post." });
    }
});
exports.meEngagementRouter.post("/wall/:id/like", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const post = await db.socialWallPost.findFirst({ where: { id: req.params.id, tenantId } });
        if (!post)
            return res.status(404).json({ error: "Post not found." });
        const likedBy = Array.isArray(post.likedByJson) ? post.likedByJson : [];
        const nextLiked = likedBy.includes(emp.id)
            ? likedBy.filter((id) => id !== emp.id)
            : [...likedBy, emp.id];
        const updated = await db.socialWallPost.update({
            where: { id: post.id },
            data: { likedByJson: nextLiked, likesCount: nextLiked.length },
        });
        invalidateMeEngagementHubCache(tenantId);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to toggle like." });
    }
});
exports.meEngagementRouter.post("/kudos", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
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
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /kudos (peerKudosTransaction) requires complete scoped set for transactional/business integrity
        const given = await db.peerKudosTransaction.findMany({
            where: { tenantId, fromEmployeeId: emp.id, createdAt: { gte: monthStart } },
            select: { points: true },
        });
        const usedThisMonth = given.reduce((s, g) => s + Number(g.points || 0), 0);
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
            .catch(() => { });
        invalidateMeEngagementHubCache(tenantId);
        return res.status(201).json(kudos);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to send peer kudos." });
    }
});
exports.meEngagementRouter.post("/rewards/:itemId/redeem", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const item = await db.rewardCatalogItem.findFirst({
            where: { id: req.params.itemId, tenantId, isActive: true },
        });
        if (!item)
            return res.status(404).json({ error: "Reward item not found." });
        if (item.stockCount !== null && item.stockCount <= 0) {
            return res.status(400).json({ error: "This reward is currently out of stock." });
        }
        const [received, spent] = await Promise.all([
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /rewards/:itemId/redeem (peerKudosTransaction) requires complete scoped set for transactional/business integrity
            db.peerKudosTransaction.findMany({ where: { tenantId, toEmployeeId: emp.id }, select: { points: true } }),
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /rewards/:itemId/redeem (rewardRedemption) requires complete scoped set for transactional/business integrity
            db.rewardRedemption.findMany({
                where: { tenantId, employeeId: emp.id, status: { not: "rejected" } },
                select: { pointsSpent: true },
            }),
        ]);
        const wallet = (0, engagement_engine_service_1.computeEmployeeKudosWallet)({
            receivedPoints: received.map((r) => r.points),
            spentPoints: spent.map((s) => s.pointsSpent),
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
        invalidateMeEngagementHubCache(tenantId);
        return res.status(201).json(redemption);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to redeem reward." });
    }
});
