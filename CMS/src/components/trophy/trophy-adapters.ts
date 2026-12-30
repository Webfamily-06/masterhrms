import type { LeaderboardRanking } from "@/components/trophy/leaderboard-podium";
import type { LeaderboardRankingItem } from "@/components/trophy/leaderboard-rankings";
import type { UserMilestone } from "@/components/trophy/milestone-card";
import type { PointsAward } from "@/components/trophy/points-awards";
import type { PointsLevelTimeline } from "@/components/trophy/points-levels-timeline";
import type { StreakPeriod } from "@/components/trophy/streak-calendar";

export interface KudosRecordLike {
  id?: string;
  toEmployeeId?: string;
  toEmployee?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    position?: string;
    department?: { name?: string } | string | null;
    avatarUrl?: string | null;
    photoUrl?: string | null;
  } | null;
  fromEmployee?: {
    firstName?: string;
    lastName?: string;
  } | null;
  points?: number | string | null;
  coreValue?: string | null;
  createdAt?: string | Date | null;
}

export interface KudosLeaderboardSummary {
  podiumRankings: LeaderboardRanking[];
  rankings: LeaderboardRankingItem[];
  fromDate: string;
  toDate: string;
  totalPointsAwarded: number;
  totalRecognitions: number;
}

export function buildKudosLeaderboard(kudos: KudosRecordLike[]): KudosLeaderboardSummary {
  const byRecipient = new Map<
    string,
    {
      userId: string;
      userName: string;
      avatarUrl: string | null;
      points: number;
      count: number;
      values: Map<string, number>;
    }
  >();

  let earliestMs = Infinity;
  let latestMs = -Infinity;
  let totalPointsAwarded = 0;

  for (const k of kudos) {
    const recipientId = String(k.toEmployee?.id || k.toEmployeeId || "").trim();
    if (!recipientId) continue;

    const pts = Math.max(0, Number(k.points) || 0);
    totalPointsAwarded += pts;

    if (k.createdAt) {
      const ts = new Date(k.createdAt).getTime();
      if (Number.isFinite(ts)) {
        if (ts < earliestMs) earliestMs = ts;
        if (ts > latestMs) latestMs = ts;
      }
    }

    const fullName =
      `${k.toEmployee?.firstName || ""} ${k.toEmployee?.lastName || ""}`.trim() || "Team Member";
    const avatarUrl = k.toEmployee?.avatarUrl || k.toEmployee?.photoUrl || null;
    const existing = byRecipient.get(recipientId);

    if (existing) {
      existing.points += pts;
      existing.count += 1;
      if (k.coreValue) {
        existing.values.set(k.coreValue, (existing.values.get(k.coreValue) || 0) + 1);
      }
    } else {
      const values = new Map<string, number>();
      if (k.coreValue) values.set(k.coreValue, 1);
      byRecipient.set(recipientId, {
        userId: recipientId,
        userName: fullName,
        avatarUrl,
        points: pts,
        count: 1,
        values,
      });
    }
  }

  const sorted = Array.from(byRecipient.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.count !== a.count) return b.count - a.count;
    return a.userName.localeCompare(b.userName);
  });

  const rankings: LeaderboardRankingItem[] = sorted.map((entry, index) => {
    let topValue = "";
    let topValueCount = 0;
    for (const [val, cnt] of entry.values.entries()) {
      if (cnt > topValueCount) {
        topValue = val;
        topValueCount = cnt;
      }
    }
    const byline = topValue
      ? `${entry.count} recognition${entry.count === 1 ? "" : "s"} · ${topValue}`
      : `${entry.count} recognition${entry.count === 1 ? "" : "s"}`;

    return {
      userId: entry.userId,
      userName: entry.userName,
      rank: index + 1,
      value: entry.points,
      byline,
      avatarUrl: entry.avatarUrl,
    };
  });

  const podiumRankings: LeaderboardRanking[] = rankings.slice(0, 3).map((r) => ({
    userId: r.userId,
    userName: r.userName,
    rank: r.rank,
    value: r.value,
    avatarUrl: r.avatarUrl,
  }));

  const now = new Date();
  const fallbackFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const fromDate = Number.isFinite(earliestMs) ? new Date(earliestMs).toISOString() : fallbackFrom.toISOString();
  const toDate = Number.isFinite(latestMs) ? new Date(latestMs).toISOString() : now.toISOString();

  return {
    podiumRankings,
    rankings,
    fromDate,
    toDate,
    totalPointsAwarded,
    totalRecognitions: kudos.length,
  };
}

export interface RewardCatalogItemLike {
  id: string;
  title: string;
  category?: string | null;
  pointsCost?: number | string | null;
}

export function buildRewardPointLevels(rewards: RewardCatalogItemLike[]): PointsLevelTimeline[] {
  return rewards
    .map((item) => ({
      id: String(item.id),
      name: String(item.title || "Reward Tier"),
      description: item.category ? `${String(item.category).toUpperCase()} reward` : "Company reward item",
      points: Math.max(0, Number(item.pointsCost) || 0),
    }))
    .filter((item) => item.points > 0)
    .sort((a, b) => a.points - b.points);
}

export interface RedemptionLike {
  id: string;
  pointsSpent?: number | string | null;
  status?: string | null;
  createdAt?: string | Date | null;
  rewardItem?: { title?: string | null; pointsCost?: number | string | null } | null;
}

export function buildRedemptionPointHistory(
  redemptions: RedemptionLike[],
  currentBalance: number,
): PointsAward[] {
  const sorted = [...redemptions].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  let runningBalance = Math.max(0, Number(currentBalance) || 0);
  return sorted.map((r) => {
    const cost = Math.max(0, Number(r.pointsSpent ?? r.rewardItem?.pointsCost) || 0);
    const totalAfter = runningBalance;
    runningBalance += cost;
    return {
      id: String(r.id),
      awarded: -cost,
      date: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
      total: totalAfter,
      trigger: {
        id: `redeem-${r.id}`,
        type: "achievement",
        points: -cost,
        achievementName: `${r.rewardItem?.title || "Reward Redemption"}${r.status ? ` (${r.status})` : ""}`,
      },
    };
  });
}

export interface EmployeeAwardLike {
  id: string;
  awardTypeId?: string | null;
  awardDate?: string | Date | null;
  createdAt?: string | Date | null;
  description?: string | null;
  giftItem?: string | null;
  awardType?: {
    id?: string;
    name?: string | null;
    description?: string | null;
    imageUrl?: string | null;
  } | null;
}

export interface AwardCategoryLike {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
}

export interface AwardMilestonesSummary {
  allMilestones: UserMilestone[];
  earnedMilestones: UserMilestone[];
  highlightedMilestones: UserMilestone[];
  awardByMilestoneId: Record<string, EmployeeAwardLike>;
}

export function buildAwardMilestones(
  awards: EmployeeAwardLike[],
  categories: AwardCategoryLike[],
): AwardMilestonesSummary {
  const earnedByTypeKey = new Map<string, EmployeeAwardLike>();
  const sortedAwards = [...awards].sort((a, b) => {
    const ta = a.awardDate || a.createdAt ? new Date(a.awardDate || a.createdAt || 0).getTime() : 0;
    const tb = b.awardDate || b.createdAt ? new Date(b.awardDate || b.createdAt || 0).getTime() : 0;
    return tb - ta;
  });

  for (const a of sortedAwards) {
    const typeId = a.awardType?.id || a.awardTypeId;
    const typeName = (a.awardType?.name || a.giftItem || "").trim().toLowerCase();
    if (typeId && !earnedByTypeKey.has(`id:${typeId}`)) {
      earnedByTypeKey.set(`id:${typeId}`, a);
    }
    if (typeName && !earnedByTypeKey.has(`name:${typeName}`)) {
      earnedByTypeKey.set(`name:${typeName}`, a);
    }
  }

  const allMilestones: UserMilestone[] = [];
  const awardByMilestoneId: Record<string, EmployeeAwardLike> = {};
  const matchedAwardIds = new Set<string>();

  for (const cat of categories) {
    const matched =
      earnedByTypeKey.get(`id:${cat.id}`) ||
      earnedByTypeKey.get(`name:${String(cat.name || "").trim().toLowerCase()}`) ||
      null;

    if (matched) matchedAwardIds.add(matched.id);

    const achievedAt = matched
      ? new Date(matched.awardDate || matched.createdAt || Date.now()).toISOString()
      : null;

    const milestoneId = matched ? matched.id : `cat-${cat.id}`;
    if (matched) awardByMilestoneId[milestoneId] = matched;

    allMilestones.push({
      id: milestoneId,
      name: cat.name,
      description: matched?.description || cat.description || "Company recognition milestone",
      trigger: "api",
      badgeUrl: matched?.awardType?.imageUrl || cat.imageUrl || null,
      achievedAt,
    });
  }

  // Include conferred awards whose category isn't in active categories list
  for (const a of sortedAwards) {
    if (matchedAwardIds.has(a.id)) continue;
    awardByMilestoneId[a.id] = a;
    allMilestones.push({
      id: a.id,
      name: a.awardType?.name || a.giftItem || "Corporate Award",
      description: a.description || a.awardType?.description || "Conferred corporate recognition",
      trigger: "api",
      badgeUrl: a.awardType?.imageUrl || null,
      achievedAt: new Date(a.awardDate || a.createdAt || Date.now()).toISOString(),
    });
  }

  // Earned first (newest first), then locked alphabetically
  allMilestones.sort((a, b) => {
    if (a.achievedAt && !b.achievedAt) return -1;
    if (!a.achievedAt && b.achievedAt) return 1;
    if (a.achievedAt && b.achievedAt) {
      return new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime();
    }
    return a.name.localeCompare(b.name);
  });

  const earnedMilestones = allMilestones.filter((m) => m.achievedAt !== null);
  const highlightedMilestones =
    earnedMilestones.length > 0 ? earnedMilestones.slice(0, 3) : allMilestones.slice(0, 3);

  return {
    allMilestones,
    earnedMilestones,
    highlightedMilestones,
    awardByMilestoneId,
  };
}

export interface AttendanceRecordLike {
  id?: string;
  date?: string | Date | null;
  attendanceDate?: string | Date | null;
  status?: string | null;
  checkIn?: string | Date | null;
}

export interface AttendanceStreakSummary {
  streakPeriods: StreakPeriod[];
  currentStreak: number;
  longestStreak: number;
  totalPresentDays: number;
}

const PRESENT_STATUSES = new Set(["present", "on_time", "wfh", "late", "half_day"]);
const NON_PRESENT_STATUSES = new Set(["absent", "leave", "unpaid_leave", "lop", "on_leave"]);

function toUtcYmd(input: string | Date): string | null {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.trim())) {
    return input.trim().slice(0, 10);
  }
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function diffDaysYmd(startYmd: string, endYmd: string): number {
  const [y1, m1, d1] = startYmd.split("-").map(Number);
  const [y2, m2, d2] = endYmd.split("-").map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / (24 * 60 * 60 * 1000));
}

export function computeAttendanceStreak(
  records: AttendanceRecordLike[],
  referenceTodayYmd?: string,
): AttendanceStreakSummary {
  const activeDatesSet = new Set<string>();

  for (const rec of records) {
    const rawDate = rec.date ?? rec.attendanceDate;
    if (!rawDate) continue;
    const status = String(rec.status || "").trim().toLowerCase();
    if (NON_PRESENT_STATUSES.has(status)) continue;
    const isPresent = PRESENT_STATUSES.has(status) || Boolean(rec.checkIn);
    if (!isPresent) continue;

    const ymd = toUtcYmd(rawDate);
    if (ymd) activeDatesSet.add(ymd);
  }

  const activeDates = Array.from(activeDatesSet).sort();
  if (activeDates.length === 0) {
    return {
      streakPeriods: [],
      currentStreak: 0,
      longestStreak: 0,
      totalPresentDays: 0,
    };
  }

  const streakPeriods: StreakPeriod[] = [];
  let runStart = activeDates[0];
  let runPrev = activeDates[0];
  let runLen = 1;
  let longestStreak = 1;

  for (let i = 1; i < activeDates.length; i += 1) {
    const curr = activeDates[i];
    if (diffDaysYmd(runPrev, curr) === 1) {
      runPrev = curr;
      runLen += 1;
      if (runLen > longestStreak) longestStreak = runLen;
    } else {
      streakPeriods.push({ periodStart: runStart, periodEnd: runPrev });
      runStart = curr;
      runPrev = curr;
      runLen = 1;
    }
  }
  streakPeriods.push({ periodStart: runStart, periodEnd: runPrev });

  const todayYmd = referenceTodayYmd || toUtcYmd(new Date()) || activeDates[activeDates.length - 1];
  const yesterdayYmd = addDaysYmd(todayYmd, -1);
  const latestPeriod = streakPeriods[streakPeriods.length - 1];

  let currentStreak = 0;
  if (latestPeriod.periodEnd === todayYmd || latestPeriod.periodEnd === yesterdayYmd) {
    currentStreak = diffDaysYmd(latestPeriod.periodStart, latestPeriod.periodEnd) + 1;
  }

  return {
    streakPeriods,
    currentStreak,
    longestStreak,
    totalPresentDays: activeDates.length,
  };
}
