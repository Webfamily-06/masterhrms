"use strict";
/**
 * Wave 2 (A6): Employee Engagement Suite Calculation Engine
 * Pure deterministic helpers for eNPS scoring (-100 to +100), k-anonymity department
 * sentiment heatmaps, automated upcoming birthdays/work anniversaries, and kudos point wallets.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeEnpsMetrics = computeEnpsMetrics;
exports.computeDepartmentSentimentHeatmap = computeDepartmentSentimentHeatmap;
exports.computeUpcomingCelebrations = computeUpcomingCelebrations;
exports.computeEmployeeKudosWallet = computeEmployeeKudosWallet;
function computeEnpsMetrics(scores) {
    const valid = scores
        .filter((s) => typeof s === "number" && Number.isFinite(s) && s >= 0 && s <= 10);
    const total = valid.length;
    if (total === 0) {
        return {
            totalResponses: 0,
            promoters: 0,
            passives: 0,
            detractors: 0,
            promoterPct: 0,
            passivePct: 0,
            detractorPct: 0,
            enpsScore: 0,
            band: "No Data",
        };
    }
    const promoters = valid.filter((s) => s >= 9).length;
    const passives = valid.filter((s) => s >= 7 && s <= 8).length;
    const detractors = valid.filter((s) => s <= 6).length;
    const promoterPct = Math.round((promoters / total) * 1000) / 10;
    const passivePct = Math.round((passives / total) * 1000) / 10;
    const detractorPct = Math.round((detractors / total) * 1000) / 10;
    const enpsScore = Math.round(promoterPct - detractorPct);
    const band = enpsScore >= 50
        ? "World-Class"
        : enpsScore >= 30
            ? "Excellent"
            : enpsScore >= 10
                ? "Healthy"
                : enpsScore >= 0
                    ? "Needs Focus"
                    : "Critical";
    return {
        totalResponses: total,
        promoters,
        passives,
        detractors,
        promoterPct,
        passivePct,
        detractorPct,
        enpsScore,
        band,
    };
}
function computeDepartmentSentimentHeatmap(responses, minAnonymityCount = 3) {
    const groups = new Map();
    for (const r of responses) {
        const key = r.departmentId || "unassigned";
        const name = r.departmentName || "General / Unassigned";
        if (!groups.has(key)) {
            groups.set(key, { name, enps: [], sentiments: [], count: 0 });
        }
        const g = groups.get(key);
        g.count += 1;
        if (typeof r.enpsScore === "number" && Number.isFinite(r.enpsScore))
            g.enps.push(r.enpsScore);
        if (typeof r.sentimentScore === "number" && Number.isFinite(r.sentimentScore)) {
            g.sentiments.push(r.sentimentScore);
        }
    }
    const threshold = Math.max(1, minAnonymityCount);
    return Array.from(groups.entries()).map(([departmentId, g]) => {
        const protectedFlag = g.count < threshold;
        if (protectedFlag) {
            return {
                departmentId,
                departmentName: g.name,
                responseCount: g.count,
                anonymityProtected: true,
                enpsScore: null,
                avgSentiment: null,
            };
        }
        const enps = g.enps.length > 0 ? computeEnpsMetrics(g.enps).enpsScore : null;
        const avgSentiment = g.sentiments.length > 0
            ? Math.round((g.sentiments.reduce((a, b) => a + b, 0) / g.sentiments.length) * 100) / 100
            : null;
        return {
            departmentId,
            departmentName: g.name,
            responseCount: g.count,
            anonymityProtected: false,
            enpsScore: enps,
            avgSentiment,
        };
    });
}
function computeUpcomingCelebrations(employees, referenceDate = new Date(), windowDays = 30) {
    const ref = new Date(referenceDate);
    const refUtc = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
    const events = [];
    const evalAnnualEvent = (rawDate) => {
        if (!rawDate)
            return null;
        const d = new Date(rawDate);
        if (Number.isNaN(d.getTime()))
            return null;
        let candidate = Date.UTC(ref.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        if (candidate < refUtc) {
            candidate = Date.UTC(ref.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate());
        }
        const daysAway = Math.round((candidate - refUtc) / 86400000);
        if (daysAway < 0 || daysAway > windowDays)
            return null;
        const eventYear = new Date(candidate).getUTCFullYear();
        return {
            daysAway,
            eventDate: new Date(candidate).toISOString().split("T")[0],
            yearsDiff: eventYear - d.getUTCFullYear(),
        };
    };
    for (const emp of employees) {
        const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim();
        const bday = evalAnnualEvent(emp.dateOfBirth);
        if (bday) {
            events.push({
                employeeId: emp.id,
                employeeName: fullName,
                position: emp.position || "Team Member",
                type: "birthday",
                eventDate: bday.eventDate,
                daysAway: bday.daysAway,
            });
        }
        const anniv = evalAnnualEvent(emp.joinedAt);
        if (anniv && anniv.yearsDiff >= 1) {
            events.push({
                employeeId: emp.id,
                employeeName: fullName,
                position: emp.position || "Team Member",
                type: "work_anniversary",
                eventDate: anniv.eventDate,
                daysAway: anniv.daysAway,
                yearsCompleted: anniv.yearsDiff,
            });
        }
    }
    return events.sort((a, b) => a.daysAway - b.daysAway);
}
function computeEmployeeKudosWallet(input) {
    const allowance = Math.max(0, Number(input.monthlyAllowance ?? 200));
    const totalEarned = input.receivedPoints.reduce((a, b) => a + Number(b || 0), 0);
    const totalRedeemed = input.spentPoints.reduce((a, b) => a + Number(b || 0), 0);
    const availableBalance = Math.max(0, totalEarned - totalRedeemed);
    const givenThisMonth = input.givenThisMonthPoints.reduce((a, b) => a + Number(b || 0), 0);
    const remainingMonthlyAllowance = Math.max(0, allowance - givenThisMonth);
    return {
        totalEarned,
        totalRedeemed,
        availableBalance,
        givenThisMonth,
        monthlyAllowance: allowance,
        remainingMonthlyAllowance,
    };
}
