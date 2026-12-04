"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const whatsapp_ess_engine_service_1 = require("../whatsapp-ess-engine.service");
const engagement_engine_service_1 = require("../engagement-engine.service");
(0, node_test_1.describe)("Wave 1 (A5) WhatsApp Self-Service Bot Command Parser", () => {
    (0, node_test_1.it)("normalizes E.164, dashed, and local 10-digit Indian phone numbers consistently", () => {
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.normalizeIndianPhoneDigits)("+91 98765-43210"), "9876543210");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.normalizeIndianPhoneDigits)("919876543210"), "9876543210");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.normalizeIndianPhoneDigits)("09876543210"), "9876543210");
    });
    (0, node_test_1.it)("parses employee ESS and manager approval commands accurately", () => {
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("hi").intent, "help_menu");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("LEAVE BALANCE").intent, "leave_balance");
        const leaveCmd = (0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("APPLY LEAVE 2 CL Family wedding");
        strict_1.default.equal(leaveCmd.intent, "apply_leave");
        strict_1.default.equal(leaveCmd.days, 2);
        strict_1.default.equal(leaveCmd.leaveTypeHint, "CL");
        strict_1.default.equal(leaveCmd.reason, "Family wedding");
        const approveCmd = (0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("APPROVE A1B2C3D4");
        strict_1.default.equal(approveCmd.intent, "manager_approve");
        strict_1.default.equal(approveCmd.targetId, "A1B2C3D4");
        const rejectCmd = (0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("REJECT A1B2C3D4 Sprint release week");
        strict_1.default.equal(rejectCmd.intent, "manager_reject");
        strict_1.default.equal(rejectCmd.reason, "Sprint release week");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("ATTENDANCE").intent, "attendance_status");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("PAYSLIP").intent, "payslip_latest");
        strict_1.default.equal((0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("FORM 130").intent, "tax_form");
        const ticketCmd = (0, whatsapp_ess_engine_service_1.parseWhatsAppEssCommand)("TICKET Laptop charger not working");
        strict_1.default.equal(ticketCmd.intent, "create_ticket");
        strict_1.default.equal(ticketCmd.subject, "Laptop charger not working");
    });
});
(0, node_test_1.describe)("Wave 2 (A6) Employee Engagement Suite Engine", () => {
    (0, node_test_1.it)("computes Bain & Co. eNPS (-100 to +100) and classification bands accurately", () => {
        // 6 promoters (9-10), 2 passives (7-8), 2 detractors (0-6) => 60% - 20% = +40 (Excellent)
        const res = (0, engagement_engine_service_1.computeEnpsMetrics)([10, 9, 10, 9, 9, 10, 8, 7, 5, 3]);
        strict_1.default.equal(res.totalResponses, 10);
        strict_1.default.equal(res.promoters, 6);
        strict_1.default.equal(res.passives, 2);
        strict_1.default.equal(res.detractors, 2);
        strict_1.default.equal(res.enpsScore, 40);
        strict_1.default.equal(res.band, "Excellent");
        const empty = (0, engagement_engine_service_1.computeEnpsMetrics)([]);
        strict_1.default.equal(empty.band, "No Data");
    });
    (0, node_test_1.it)("enforces k-anonymity protection on small departments in sentiment heatmap", () => {
        const heatmap = (0, engagement_engine_service_1.computeDepartmentSentimentHeatmap)([
            { departmentId: "eng", departmentName: "Engineering", enpsScore: 10, sentimentScore: 4.5 },
            { departmentId: "eng", departmentName: "Engineering", enpsScore: 9, sentimentScore: 4.0 },
            { departmentId: "eng", departmentName: "Engineering", enpsScore: 8, sentimentScore: 3.8 },
            { departmentId: "legal", departmentName: "Legal", enpsScore: 2, sentimentScore: 2.0 },
            { departmentId: "legal", departmentName: "Legal", enpsScore: 4, sentimentScore: 2.5 },
        ], 3);
        const eng = heatmap.find((d) => d.departmentId === "eng");
        strict_1.default.equal(eng.anonymityProtected, false);
        strict_1.default.equal(eng.responseCount, 3);
        strict_1.default.equal(eng.enpsScore, 67); // 2/3 promoters (66.7%) - 0% detractors -> 67
        const legal = heatmap.find((d) => d.departmentId === "legal");
        strict_1.default.equal(legal.anonymityProtected, true);
        strict_1.default.equal(legal.enpsScore, null);
        strict_1.default.equal(legal.avgSentiment, null);
    });
    (0, node_test_1.it)("identifies upcoming birthdays and work anniversaries within rolling window", () => {
        const events = (0, engagement_engine_service_1.computeUpcomingCelebrations)([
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
        ], "2026-11-29", 30);
        strict_1.default.equal(events.length, 2);
        strict_1.default.equal(events[0].type, "birthday");
        strict_1.default.equal(events[0].daysAway, 6);
        strict_1.default.equal(events[1].type, "work_anniversary");
        strict_1.default.equal(events[1].yearsCompleted, 4);
    });
    (0, node_test_1.it)("computes peer kudos points wallet and monthly giving allowance cleanly", () => {
        const wallet = (0, engagement_engine_service_1.computeEmployeeKudosWallet)({
            receivedPoints: [50, 25, 100],
            spentPoints: [100],
            givenThisMonthPoints: [50, 25],
            monthlyAllowance: 200,
        });
        strict_1.default.equal(wallet.totalEarned, 175);
        strict_1.default.equal(wallet.totalRedeemed, 100);
        strict_1.default.equal(wallet.availableBalance, 75);
        strict_1.default.equal(wallet.remainingMonthlyAllowance, 125);
    });
});
