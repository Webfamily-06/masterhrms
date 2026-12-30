import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAwardMilestones,
  buildKudosLeaderboard,
  buildRedemptionPointHistory,
  buildRewardPointLevels,
  computeAttendanceStreak,
} from "@/components/trophy/trophy-adapters";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("Trophy UI MasterHRMS data adapters & integration contracts", () => {
  it("aggregates real peer kudos into ranked leaderboard podium and rankings without fake users", () => {
    const empty = buildKudosLeaderboard([]);
    expect(empty.rankings).toEqual([]);
    expect(empty.podiumRankings).toEqual([]);
    expect(empty.totalPointsAwarded).toBe(0);

    const summary = buildKudosLeaderboard([
      {
        id: "k1",
        toEmployeeId: "e2",
        toEmployee: { id: "e2", firstName: "Ananya", lastName: "Rao" },
        points: 50,
        coreValue: "Innovation",
        createdAt: "2026-12-10T10:00:00.000Z",
      },
      {
        id: "k2",
        toEmployeeId: "e1",
        toEmployee: { id: "e1", firstName: "Karthik", lastName: "M" },
        points: 100,
        coreValue: "Ownership",
        createdAt: "2026-12-12T10:00:00.000Z",
      },
      {
        id: "k3",
        toEmployeeId: "e2",
        toEmployee: { id: "e2", firstName: "Ananya", lastName: "Rao" },
        points: 75,
        coreValue: "Innovation",
        createdAt: "2026-12-15T10:00:00.000Z",
      },
      {
        id: "k4",
        toEmployeeId: "e3",
        toEmployee: { id: "e3", firstName: "Divya", lastName: "Nair" },
        points: 25,
        coreValue: "Teamwork",
        createdAt: "2026-12-16T10:00:00.000Z",
      },
    ]);

    expect(summary.totalPointsAwarded).toBe(250);
    expect(summary.podiumRankings).toHaveLength(3);
    expect(summary.rankings[0]).toMatchObject({
      userId: "e2",
      userName: "Ananya Rao",
      rank: 1,
      value: 125,
    });
    expect(summary.rankings[0].byline).toContain("2 recognitions");
    expect(summary.rankings[0].byline).toContain("Innovation");
    expect(summary.rankings[1]).toMatchObject({ userId: "e1", rank: 2, value: 100 });
    expect(summary.rankings[2]).toMatchObject({ userId: "e3", rank: 3, value: 25 });
  });

  it("maps real company reward catalog into sorted PointsLevelsTimeline tiers and redemption ledger", () => {
    const levels = buildRewardPointLevels([
      { id: "r2", title: "Team Lunch Voucher", category: "voucher", pointsCost: 500 },
      { id: "r1", title: "Coffee Gift Card", category: "voucher", pointsCost: 150 },
      { id: "r0", title: "Invalid Freebie", category: "perk", pointsCost: 0 },
    ]);
    expect(levels.map((l) => [l.id, l.points])).toEqual([
      ["r1", 150],
      ["r2", 500],
    ]);

    const history = buildRedemptionPointHistory(
      [
        {
          id: "red-1",
          pointsSpent: 150,
          status: "fulfilled",
          createdAt: "2026-12-18T12:00:00.000Z",
          rewardItem: { title: "Coffee Gift Card" },
        },
      ],
      350,
    );
    expect(history).toHaveLength(1);
    expect(history[0].awarded).toBe(-150);
    expect(history[0].total).toBe(350);
    expect(history[0].trigger.achievementName).toContain("Coffee Gift Card");
  });

  it("combines earned awards and locked company award types into Milestone badges", () => {
    const summary = buildAwardMilestones(
      [
        {
          id: "aw-1",
          awardTypeId: "t-1",
          awardDate: "2026-11-20T00:00:00.000Z",
          description: "Zero-defect payroll launch",
          awardType: { id: "t-1", name: "Star Performer" },
        },
      ],
      [
        { id: "t-1", name: "Star Performer", description: "Quarterly excellence" },
        { id: "t-2", name: "Innovator of the Year", description: "Product breakthrough" },
      ],
    );

    expect(summary.allMilestones).toHaveLength(2);
    expect(summary.earnedMilestones).toHaveLength(1);
    expect(summary.allMilestones[0].name).toBe("Star Performer");
    expect(summary.allMilestones[0].achievedAt).not.toBeNull();
    expect(summary.allMilestones[1].name).toBe("Innovator of the Year");
    expect(summary.allMilestones[1].achievedAt).toBeNull();
    expect(summary.awardByMilestoneId["aw-1"]).toBeDefined();
  });

  it("computes accurate consecutive attendance streaks while excluding absent/leave days", () => {
    const result = computeAttendanceStreak(
      [
        { date: "2026-12-20", status: "present" },
        { date: "2026-12-21", status: "wfh" },
        { date: "2026-12-22", status: "absent" },
        { date: "2026-12-23", status: "on_leave" },
        { date: "2026-12-27", status: "present" },
        { date: "2026-12-28", status: "late" },
        { date: "2026-12-29", status: "present" },
        { date: "2026-12-30", status: "present" },
      ],
      "2026-12-30",
    );

    expect(result.totalPresentDays).toBe(6);
    expect(result.currentStreak).toBe(4);
    expect(result.longestStreak).toBe(4);
    expect(result.streakPeriods).toEqual([
      { periodStart: "2026-12-20", periodEnd: "2026-12-21" },
      { periodStart: "2026-12-27", periodEnd: "2026-12-30" },
    ]);

    const broken = computeAttendanceStreak(
      [{ date: "2026-12-25", status: "present" }],
      "2026-12-30",
    );
    expect(broken.currentStreak).toBe(0);
    expect(broken.longestStreak).toBe(1);
  });

  it("verifies all 17 Trophy UI components, CSS tokens, registry entry, and 4 page integrations exist", () => {
    const trophyFiles = fs
      .readdirSync(path.join(CMS_ROOT, "src/components/trophy"))
      .filter((f) => f.endsWith(".tsx"));
    expect(trophyFiles.length).toBeGreaterThanOrEqual(18); // 17 official + hrms-trophy-widgets.tsx

    const globalsCss = fs.readFileSync(path.join(CMS_ROOT, "src/app/globals.css"), "utf8");
    expect(globalsCss).toContain("--rank-1:");
    expect(globalsCss).toContain("--color-rank-1:");

    const componentsJson = JSON.parse(fs.readFileSync(path.join(CMS_ROOT, "components.json"), "utf8"));
    expect(componentsJson.registries?.["@trophy"]).toBe("https://ui.trophy.so/r/{name}.json");

    expect(
      fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/hr/engagement/_tabs/engagement-suite-tab.tsx"),
        "utf8",
      ),
    ).toContain("HrKudosLeaderboardSection");
    expect(
      fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/me/engagement/_tabs/engagement-core-tab.tsx"),
        "utf8",
      ),
    ).toContain("MeRewardsTierTimelineSection");
    expect(
      fs.readFileSync(path.join(CMS_ROOT, "src/app/(workspace)/me/awards/page.tsx"), "utf8"),
    ).toContain("MeAwardsMilestoneShowcase");
    expect(
      fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/me/attendance/_tabs/overview-tab.tsx"),
        "utf8",
      ),
    ).toContain("MeAttendanceStreakSection");
  });
});
