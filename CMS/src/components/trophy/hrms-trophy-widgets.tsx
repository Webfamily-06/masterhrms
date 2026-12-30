"use client";

import React, { useMemo } from "react";
import { Coins, Flame, Gift, Trophy } from "lucide-react";
import { LeaderboardCard } from "@/components/trophy/leaderboard-card";
import { MilestoneCard } from "@/components/trophy/milestone-card";
import { MilestoneGrid } from "@/components/trophy/milestone-grid";
import { PointsAwards } from "@/components/trophy/points-awards";
import { PointsBadge } from "@/components/trophy/points-badge";
import { PointsLevelsTimeline } from "@/components/trophy/points-levels-timeline";
import { StreakBadge } from "@/components/trophy/streak-badge";
import { StreakCard } from "@/components/trophy/streak-card";
import {
  buildAwardMilestones,
  buildKudosLeaderboard,
  buildRedemptionPointHistory,
  buildRewardPointLevels,
  computeAttendanceStreak,
  type AttendanceRecordLike,
  type AwardCategoryLike,
  type EmployeeAwardLike,
  type KudosRecordLike,
  type RedemptionLike,
  type RewardCatalogItemLike,
} from "@/components/trophy/trophy-adapters";

export function HrKudosLeaderboardSection({
  kudos,
  totalKudosPoints,
}: {
  kudos: KudosRecordLike[];
  totalKudosPoints: number;
}) {
  const summary = useMemo(() => buildKudosLeaderboard(kudos), [kudos]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <PointsBadge
          name="Total Kudos Points Awarded"
          total={totalKudosPoints || summary.totalPointsAwarded}
          icon={Coins}
          size="sm"
          className="rounded-xl border-border/80"
        />
        <PointsBadge
          name="Recognized Team Members"
          total={summary.rankings.length}
          icon={Trophy}
          size="sm"
          className="rounded-xl border-border/80"
        />
      </div>

      {summary.rankings.length > 0 ? (
        <LeaderboardCard
          title="Peer Recognition Leaderboard"
          fromDate={summary.fromDate}
          toDate={summary.toDate}
          podiumRankings={summary.podiumRankings}
          rankings={summary.rankings}
          className="border-border/80 shadow-xs"
        />
      ) : (
        <div className="rounded-xl border border-border/80 bg-card p-5 text-center text-xs text-muted-foreground">
          Peer Recognition Leaderboard will populate automatically once employees award kudos points.
        </div>
      )}
    </div>
  );
}

export function MeKudosWalletTrophyBar({
  availableBalance,
  totalEarned,
}: {
  availableBalance: number;
  totalEarned: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <PointsBadge
        name="Available Kudos Points"
        total={Math.max(0, Number(availableBalance) || 0)}
        icon={Coins}
        size="sm"
        className="rounded-xl border-border/80"
      />
      <PointsBadge
        name="Lifetime Points Earned"
        total={Math.max(0, Number(totalEarned) || 0)}
        icon={Trophy}
        size="sm"
        className="rounded-xl border-border/80"
      />
    </div>
  );
}

export function MeRewardsTierTimelineSection({
  availableBalance,
  rewards,
  redemptions,
}: {
  availableBalance: number;
  rewards: RewardCatalogItemLike[];
  redemptions: RedemptionLike[];
}) {
  const levels = useMemo(() => buildRewardPointLevels(rewards), [rewards]);
  const redemptionHistory = useMemo(
    () => buildRedemptionPointHistory(redemptions, availableBalance),
    [redemptions, availableBalance],
  );

  if (levels.length === 0 && redemptionHistory.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
      {levels.length > 0 && (
        <div className="lg:col-span-7 rounded-xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Reward Unlock Progress</h3>
          </div>
          <PointsLevelsTimeline
            levels={levels}
            currentPoints={Math.max(0, Number(availableBalance) || 0)}
            currentLevelLabel="Ready to redeem"
            formatPoints={(v) => `${v.toLocaleString()} pts`}
          />
        </div>
      )}

      {redemptionHistory.length > 0 && (
        <div
          className={
            levels.length > 0
              ? "lg:col-span-5 rounded-xl border border-border/80 bg-card p-5 shadow-xs space-y-3"
              : "lg:col-span-12 rounded-xl border border-border/80 bg-card p-5 shadow-xs space-y-3"
          }
        >
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Points Redemption Ledger</h3>
          </div>
          <PointsAwards
            awards={redemptionHistory}
            formatTotalPoints={(v) => `${v.toLocaleString()} pts`}
            formatAwardedPoints={(v) => `${v.toLocaleString()} pts`}
          />
        </div>
      )}
    </div>
  );
}

export function MeAwardsMilestoneShowcase({
  awards,
  awardCategories,
  onSelectAward,
}: {
  awards: EmployeeAwardLike[];
  awardCategories: AwardCategoryLike[];
  onSelectAward?: (award: EmployeeAwardLike) => void;
}) {
  const summary = useMemo(
    () => buildAwardMilestones(awards, awardCategories),
    [awards, awardCategories],
  );

  if (summary.allMilestones.length === 0) return null;

  const handleMilestoneClick = (milestone: { id: string }) => {
    const matched = summary.awardByMilestoneId[milestone.id];
    if (matched && onSelectAward) {
      onSelectAward(matched);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5">
        <MilestoneCard
          milestones={summary.allMilestones}
          highlightedMilestones={summary.highlightedMilestones}
          badgeSize="sm"
          lockedStyle="grayscale"
          onMilestoneClick={handleMilestoneClick}
          className="border-border/80 shadow-xs h-full"
        />
      </div>
      <div className="lg:col-span-7 rounded-2xl border border-border/80 bg-card p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-semibold text-foreground">Corporate Honors &amp; Milestone Badges</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {summary.earnedMilestones.length} of {summary.allMilestones.length} company recognition categories unlocked. Click any earned badge to open its certificate.
          </p>
        </div>
        <MilestoneGrid
          milestones={summary.allMilestones}
          columns={3}
          badgeSize="default"
          onMilestoneClick={handleMilestoneClick}
        />
      </div>
    </div>
  );
}

export function MeAttendanceStreakSection({
  records,
  onViewCalendar,
}: {
  records: AttendanceRecordLike[];
  onViewCalendar?: () => void;
}) {
  const streak = useMemo(() => computeAttendanceStreak(records), [records]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      <div className="lg:col-span-3 rounded-2xl border border-border/80 bg-card p-5 shadow-xs flex flex-col items-center justify-center gap-3">
        <StreakBadge
          length={streak.currentStreak}
          frequency="daily"
          subtitle={
            streak.longestStreak > 0
              ? `Best: ${streak.longestStreak} day${streak.longestStreak === 1 ? "" : "s"}`
              : "Check in daily to start"
          }
          icon={<Flame className="h-6 w-6 text-primary" />}
          className="border-0 bg-transparent p-0"
        />
      </div>

      <div className="lg:col-span-9">
        <StreakCard
          title="Attendance Consistency Streak"
          streak={streak.streakPeriods}
          currentStreak={streak.currentStreak}
          longestStreak={streak.longestStreak}
          total={streak.totalPresentDays}
          actionLabel="Monthly Calendar"
          onActionClick={onViewCalendar}
          showHowItWorks
          howItWorksTitle="How attendance streaks are calculated"
          howItWorksItems={[
            "Derived directly from your verified check-in, present, and WFH attendance logs.",
            "Consecutive recorded present days increment your active streak and best record.",
            "Absence or leave records break a consecutive daily run; regularization updates recalculate automatically.",
          ]}
          className="border-border/80 shadow-xs"
        />
      </div>
    </div>
  );
}
