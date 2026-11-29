import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeIndianPhoneDigits,
  parseWhatsAppEssCommand,
} from "../whatsapp-ess-engine.service";
import {
  computeEnpsMetrics,
  computeDepartmentSentimentHeatmap,
  computeUpcomingCelebrations,
  computeEmployeeKudosWallet,
} from "../engagement-engine.service";

describe("Wave 1 (A5) WhatsApp Self-Service Bot Command Parser", () => {
  it("normalizes E.164, dashed, and local 10-digit Indian phone numbers consistently", () => {
    assert.equal(normalizeIndianPhoneDigits("+91 98765-43210"), "9876543210");
    assert.equal(normalizeIndianPhoneDigits("919876543210"), "9876543210");
    assert.equal(normalizeIndianPhoneDigits("09876543210"), "9876543210");
  });

  it("parses employee ESS and manager approval commands accurately", () => {
    assert.equal(parseWhatsAppEssCommand("hi").intent, "help_menu");
    assert.equal(parseWhatsAppEssCommand("LEAVE BALANCE").intent, "leave_balance");

    const leaveCmd = parseWhatsAppEssCommand("APPLY LEAVE 2 CL Family wedding");
    assert.equal(leaveCmd.intent, "apply_leave");
    assert.equal(leaveCmd.days, 2);
    assert.equal(leaveCmd.leaveTypeHint, "CL");
    assert.equal(leaveCmd.reason, "Family wedding");

    const approveCmd = parseWhatsAppEssCommand("APPROVE A1B2C3D4");
    assert.equal(approveCmd.intent, "manager_approve");
    assert.equal(approveCmd.targetId, "A1B2C3D4");

    const rejectCmd = parseWhatsAppEssCommand("REJECT A1B2C3D4 Sprint release week");
    assert.equal(rejectCmd.intent, "manager_reject");
    assert.equal(rejectCmd.reason, "Sprint release week");

    assert.equal(parseWhatsAppEssCommand("ATTENDANCE").intent, "attendance_status");
    assert.equal(parseWhatsAppEssCommand("PAYSLIP").intent, "payslip_latest");
    assert.equal(parseWhatsAppEssCommand("FORM 130").intent, "tax_form");

    const ticketCmd = parseWhatsAppEssCommand("TICKET Laptop charger not working");
    assert.equal(ticketCmd.intent, "create_ticket");
    assert.equal(ticketCmd.subject, "Laptop charger not working");
  });
});

describe("Wave 2 (A6) Employee Engagement Suite Engine", () => {
  it("computes Bain & Co. eNPS (-100 to +100) and classification bands accurately", () => {
    // 6 promoters (9-10), 2 passives (7-8), 2 detractors (0-6) => 60% - 20% = +40 (Excellent)
    const res = computeEnpsMetrics([10, 9, 10, 9, 9, 10, 8, 7, 5, 3]);
    assert.equal(res.totalResponses, 10);
    assert.equal(res.promoters, 6);
    assert.equal(res.passives, 2);
    assert.equal(res.detractors, 2);
    assert.equal(res.enpsScore, 40);
    assert.equal(res.band, "Excellent");

    const empty = computeEnpsMetrics([]);
    assert.equal(empty.band, "No Data");
  });

  it("enforces k-anonymity protection on small departments in sentiment heatmap", () => {
    const heatmap = computeDepartmentSentimentHeatmap(
      [
        { departmentId: "eng", departmentName: "Engineering", enpsScore: 10, sentimentScore: 4.5 },
        { departmentId: "eng", departmentName: "Engineering", enpsScore: 9, sentimentScore: 4.0 },
        { departmentId: "eng", departmentName: "Engineering", enpsScore: 8, sentimentScore: 3.8 },
        { departmentId: "legal", departmentName: "Legal", enpsScore: 2, sentimentScore: 2.0 },
        { departmentId: "legal", departmentName: "Legal", enpsScore: 4, sentimentScore: 2.5 },
      ],
      3
    );

    const eng = heatmap.find((d) => d.departmentId === "eng")!;
    assert.equal(eng.anonymityProtected, false);
    assert.equal(eng.responseCount, 3);
    assert.equal(eng.enpsScore, 67); // 2/3 promoters (66.7%) - 0% detractors -> 67

    const legal = heatmap.find((d) => d.departmentId === "legal")!;
    assert.equal(legal.anonymityProtected, true);
    assert.equal(legal.enpsScore, null);
    assert.equal(legal.avgSentiment, null);
  });

  it("identifies upcoming birthdays and work anniversaries within rolling window", () => {
    const events = computeUpcomingCelebrations(
      [
        {
          id: "e1",
          firstName: "Aarav",
          lastName: "Kumar",
          position: "Plant Lead",
          dateOfBirth: "1992-12-05",
          joinedAt: "2022-12-10",
        },
        {
          id: "e2",
          firstName: "Divya",
          lastName: "Nair",
          position: "HRBP",
          dateOfBirth: "1995-06-15",
          joinedAt: "2026-11-30", // < 1 year completed (0 years) -> excluded from anniversary
        },
      ],
      "2026-11-29",
      30
    );

    assert.equal(events.length, 2);
    assert.equal(events[0].type, "birthday");
    assert.equal(events[0].daysAway, 6);
    assert.equal(events[1].type, "work_anniversary");
    assert.equal(events[1].yearsCompleted, 4);
  });

  it("computes peer kudos points wallet and monthly giving allowance cleanly", () => {
    const wallet = computeEmployeeKudosWallet({
      receivedPoints: [50, 25, 100],
      spentPoints: [100],
      givenThisMonthPoints: [50, 25],
      monthlyAllowance: 200,
    });
    assert.equal(wallet.totalEarned, 175);
    assert.equal(wallet.totalRedeemed, 100);
    assert.equal(wallet.availableBalance, 75);
    assert.equal(wallet.remainingMonthlyAllowance, 125);
  });
});
