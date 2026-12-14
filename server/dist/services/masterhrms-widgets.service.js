"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHrMasterHrmsWidgets = getHrMasterHrmsWidgets;
exports.getMeMasterHrmsWidgets = getMeMasterHrmsWidgets;
const prisma_js_1 = require("../prisma.js");
const DAY_MS = 86400000;
function startOfUtcDay(d) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
function addDays(d, days) {
    return new Date(d.getTime() + days * DAY_MS);
}
function isWeekend(d) {
    const day = d.getUTCDay();
    return day === 0 || day === 6;
}
function nextWorkdayAfter(d) {
    let cur = addDays(d, 1);
    while (isWeekend(cur))
        cur = addDays(cur, 1);
    return cur;
}
function fmtShortDayDate(d) {
    return new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    }).format(d);
}
function fmtWeekdayNum(d) {
    const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(d);
    const day = d.getUTCDate();
    return `${wd} ${day}`;
}
function fmtBackLabel(endDate, today) {
    const backDate = nextWorkdayAfter(startOfUtcDay(endDate));
    const diffDays = Math.round((backDate.getTime() - today.getTime()) / DAY_MS);
    if (diffDays <= 0)
        return "back today";
    if (diffDays === 1)
        return "back tomorrow";
    if (diffDays <= 6) {
        const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(backDate);
        return `back ${wd}`;
    }
    const md = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(backDate);
    return `back ${md}`;
}
function classifyLeaveReason(leaveTypeName) {
    const s = String(leaveTypeName || "").toLowerCase();
    if (s.includes("sick") || s.includes("medical") || s.includes("health"))
        return "sick";
    if (s.includes("matern") || s.includes("patern") || s.includes("parent"))
        return "parental";
    if (s.includes("travel") || s.includes("business") || s.includes("trip") || s.includes("duty") || s.includes("client")) {
        return "travel";
    }
    return "vacation";
}
function classifyCandidateStage(stage) {
    const s = String(stage || "applied").toLowerCase();
    if (s.includes("reject") || s.includes("withdraw") || s.includes("drop") || s.includes("disqual"))
        return -1;
    if (s.includes("offer") || s.includes("hire") || s.includes("accept") || s.includes("onboard"))
        return 3;
    if (s.includes("interview") || s.includes("round") || s.includes("tech") || s.includes("final") || s.includes("panel"))
        return 2;
    if (s.includes("screen") || s.includes("shortlist") || s.includes("assess") || s.includes("review") || s.includes("phone"))
        return 1;
    return 0;
}
function classifyOnboardingStatus(status, isOverdue = false) {
    const s = String(status || "pending").toLowerCase();
    if (s === "completed" || s === "done" || s === "verified" || s === "approved" || s === "signed")
        return "done";
    if (s === "blocked" || s === "rejected" || s === "overdue" || s === "failed" || (isOverdue && s !== "in_progress")) {
        return "blocked";
    }
    if (s === "in_progress" || s === "active" || s === "review" || s === "in_review" || s === "submitted")
        return "active";
    return "todo";
}
function fullNameOf(e) {
    if (!e)
        return "Team Member";
    return `${e.firstName || ""} ${e.lastName || ""}`.trim() || "Team Member";
}
function getQuarterBounds(now) {
    const q = Math.floor(now.getUTCMonth() / 3);
    const year = now.getUTCFullYear();
    const qStart = new Date(Date.UTC(year, q * 3, 1));
    const prevQStart = new Date(Date.UTC(year, q * 3 - 3, 1));
    return { qStart, prevQStart, qLabel: `Q${q + 1} pulse` };
}
function computeEnpsFromResponses(rows) {
    let promoters = 0;
    let passives = 0;
    let detractors = 0;
    for (const r of rows) {
        let val = r.enpsScore;
        if (val === null || val === undefined) {
            if (typeof r.sentimentScore === "number") {
                // Normalize 0..1 or 0..5 or 0..100 into 0..10
                if (r.sentimentScore <= 1)
                    val = Math.round(r.sentimentScore * 10);
                else if (r.sentimentScore <= 5)
                    val = Math.round(r.sentimentScore * 2);
                else if (r.sentimentScore <= 10)
                    val = Math.round(r.sentimentScore);
                else
                    val = Math.round(r.sentimentScore / 10);
            }
            else {
                continue;
            }
        }
        if (val >= 9)
            promoters++;
        else if (val >= 7)
            passives++;
        else
            detractors++;
    }
    const total = promoters + passives + detractors;
    const score = total > 0 ? Math.round(((promoters - detractors) / total) * 100) : 0;
    return { promoters, passives, detractors, total, score };
}
async function getHrMasterHrmsWidgets(tenantId, scopes) {
    const db = prisma_js_1.rawPrisma || prisma_js_1.prisma;
    const now = new Date();
    const today = startOfUtcDay(now);
    const tomorrow = addDays(today, 1);
    // 3rd page: next Friday (or 3 days ahead if today is Thu/Fri)
    let thirdDay = addDays(today, 2);
    while (thirdDay.getUTCDay() !== 5 && (thirdDay.getTime() - today.getTime()) / DAY_MS < 5) {
        thirdDay = addDays(thirdDay, 1);
    }
    if (thirdDay.getTime() === tomorrow.getTime())
        thirdDay = addDays(today, 3);
    const thirdLabel = thirdDay.getUTCDay() === 5
        ? "Friday"
        : new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(thirdDay);
    // 7 upcoming working days for Leave Requests shift cover
    const workdays = [];
    let cursor = new Date(today);
    while (workdays.length < 7) {
        if (!isWeekend(cursor))
            workdays.push(new Date(cursor));
        cursor = addDays(cursor, 1);
    }
    const coverRangeEnd = workdays[workdays.length - 1];
    const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const twelveMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const [tenant, employees, departments, leaveTypes, leaveRequests, payrollRuns, jobPostings, onboardings, exits, surveyResponses, latestSurvey, overtimeAttendance,] = await Promise.all([
        db.tenant.findUnique({
            where: { id: tenantId },
            select: { name: true, currency: true },
        }),
        db.employee.findMany({
            where: { tenantId },
            select: {
                id: true,
                userId: true,
                firstName: true,
                lastName: true,
                status: true,
                joinedAt: true,
                position: true,
                salary: true,
                bankAccount: true,
                managerId: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
                designation: { select: { name: true } },
                user: { select: { profile: { select: { avatarUrl: true } } } },
            },
        }),
        db.department.findMany({
            where: { tenantId, status: "active" },
            select: { id: true, name: true },
        }),
        db.leaveType.findMany({
            where: { tenantId },
            select: { id: true, name: true, daysPerYear: true },
        }),
        scopes.leave
            ? db.leaveRequest.findMany({
                where: {
                    tenantId,
                    OR: [
                        { status: "pending" },
                        {
                            status: "approved",
                            endDate: { gte: today },
                            startDate: { lte: coverRangeEnd > thirdDay ? coverRangeEnd : thirdDay },
                        },
                        {
                            status: "approved",
                            startDate: { gte: startOfYear },
                        },
                    ],
                },
                include: {
                    employee: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            departmentId: true,
                            department: { select: { id: true, name: true } },
                            user: { select: { profile: { select: { avatarUrl: true } } } },
                        },
                    },
                    leaveType: { select: { id: true, name: true, daysPerYear: true } },
                },
                orderBy: { createdAt: "asc" },
                take: 250,
            })
            : Promise.resolve([]),
        scopes.payroll
            ? db.payrollRun.findMany({
                where: { tenantId },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
                take: 3,
            })
            : Promise.resolve([]),
        scopes.recruitment
            ? db.jobPosting.findMany({
                where: {
                    tenantId,
                    status: { in: ["published", "open", "active", "PUBLISHED", "OPEN", "ACTIVE"] },
                },
                include: {
                    department: { select: { id: true, name: true } },
                    hiringManager: {
                        select: {
                            firstName: true,
                            lastName: true,
                            user: { select: { profile: { select: { avatarUrl: true } } } },
                        },
                    },
                    candidates: { select: { id: true, stage: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 25,
            })
            : Promise.resolve([]),
        db.candidateOnboarding.findMany({
            where: { tenantId },
            include: {
                candidate: { select: { fullName: true } },
                offer: {
                    select: {
                        designation: { select: { name: true } },
                        department: { select: { name: true } },
                    },
                },
                hrOwner: { select: { firstName: true, lastName: true, userId: true } },
                buddy: { select: { firstName: true, lastName: true, userId: true } },
                tasks: { orderBy: [{ dueOffsetDays: "asc" }, { sequence: "asc" }] },
            },
            orderBy: { createdAt: "desc" },
            take: 3,
        }),
        db.employeeExit.findMany({
            where: { tenantId },
            select: {
                id: true,
                employeeId: true,
                exitType: true,
                status: true,
                resignationDate: true,
                lastWorkingDay: true,
            },
        }),
        db.engagementSurveyResponse.findMany({
            where: { tenantId },
            select: {
                enpsScore: true,
                sentimentScore: true,
                departmentId: true,
                submittedAt: true,
            },
            orderBy: { submittedAt: "desc" },
            take: 1000,
        }),
        db.engagementSurvey.findFirst({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            select: { title: true },
        }),
        scopes.payroll
            ? db.attendance.findMany({
                where: {
                    tenantId,
                    date: { gte: addDays(today, -30) },
                    overtimeMinutes: { gt: 120 },
                },
                include: {
                    employee: {
                        select: {
                            firstName: true,
                            lastName: true,
                            department: { select: { name: true } },
                        },
                    },
                },
                take: 15,
            })
            : Promise.resolve([]),
    ]);
    const activeEmployees = employees.filter((e) => String(e.status) !== "terminated");
    const staffCount = Math.max(activeEmployees.length, 1);
    // 1. WHO'S OUT (Today / Tomorrow / Third Day)
    const approvedLeaves = leaveRequests.filter((lr) => String(lr.status).toLowerCase() === "approved");
    const buildWhosOutPage = (label, dateObj) => {
        const dayMs = startOfUtcDay(dateObj).getTime();
        const seen = new Set();
        const people = [];
        for (const lr of approvedLeaves) {
            const sMs = startOfUtcDay(new Date(lr.startDate)).getTime();
            const eMs = startOfUtcDay(new Date(lr.endDate)).getTime();
            if (dayMs >= sMs && dayMs <= eMs && !seen.has(lr.employeeId)) {
                seen.add(lr.employeeId);
                people.push({
                    id: lr.employeeId,
                    name: fullNameOf(lr.employee),
                    avatarUrl: lr.employee?.user?.profile?.avatarUrl || null,
                    reason: classifyLeaveReason(lr.leaveType?.name),
                    leaveTypeName: lr.leaveType?.name || "Leave",
                    back: fmtBackLabel(new Date(lr.endDate), today),
                });
            }
        }
        // Also include employees marked status=on_leave on Today if not already listed
        if (dayMs === today.getTime()) {
            for (const emp of employees) {
                if (String(emp.status) === "on_leave" && !seen.has(emp.id)) {
                    seen.add(emp.id);
                    people.push({
                        id: emp.id,
                        name: fullNameOf(emp),
                        avatarUrl: emp?.user?.profile?.avatarUrl || null,
                        reason: "vacation",
                        leaveTypeName: "On Leave",
                        back: "scheduled leave",
                    });
                }
            }
        }
        return { label, date: fmtShortDayDate(dateObj), people };
    };
    const whosOut = {
        staffCount: activeEmployees.length,
        pages: [
            buildWhosOutPage("Today", today),
            buildWhosOutPage("Tomorrow", tomorrow),
            buildWhosOutPage(thirdLabel, thirdDay),
        ],
    };
    // 2. PAYROLL RUN
    const currency = String(tenant?.currency || "INR").toUpperCase();
    const latestRun = payrollRuns[0];
    const monthlySalarySum = activeEmployees.reduce((sum, e) => sum + Number(e.salary || 0), 0);
    const grossAmount = latestRun
        ? Number(latestRun.totalAmount ?? latestRun.totalNet ?? monthlySalarySum)
        : monthlySalarySum;
    const netAmount = latestRun ? Number(latestRun.totalNet ?? latestRun.totalAmount ?? grossAmount) : grossAmount;
    const payrollHeadcount = latestRun?.employeeCount || activeEmployees.length;
    const runMonth = latestRun?.periodMonth || now.getUTCMonth() + 1;
    const runYear = latestRun?.periodYear || now.getUTCFullYear();
    const payDayDate = new Date(Date.UTC(runYear, runMonth, 0)); // Last day of period month
    const periodLabel = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(runYear, runMonth - 1, 1)));
    const payDateLabel = `Pays ${fmtShortDayDate(payDayDate)}`;
    // Cutoff countdown: seconds until 17:00 today, or next business day 17:00
    const cutoffTarget = new Date(now);
    cutoffTarget.setHours(17, 0, 0, 0);
    if (cutoffTarget.getTime() <= now.getTime()) {
        cutoffTarget.setTime(cutoffTarget.getTime() + DAY_MS);
    }
    const cutoffSeconds = Math.max(0, Math.floor((cutoffTarget.getTime() - now.getTime()) / 1000));
    const payrollExceptions = [];
    const missingBank = activeEmployees.filter((e) => !e.bankAccount || !String(e.bankAccount).trim());
    if (missingBank.length > 0) {
        const sample = missingBank[0];
        payrollExceptions.push(missingBank.length === 1
            ? `Bank details missing · ${fullNameOf(sample)}`
            : `Bank details missing · ${fullNameOf(sample)} +${missingBank.length - 1} more`);
    }
    const overtimeByEmp = new Map();
    for (const att of overtimeAttendance) {
        const prev = overtimeByEmp.get(att.employeeId);
        overtimeByEmp.set(att.employeeId, {
            name: fullNameOf(att.employee),
            dept: att.employee.department?.name || "Ops",
            mins: (prev?.mins || 0) + Number(att.overtimeMinutes || 0),
        });
    }
    for (const [, info] of overtimeByEmp) {
        if (info.mins >= 600) {
            payrollExceptions.push(`Overtime ${(info.mins / 60).toFixed(0)} h · ${info.name}, ${info.dept}`);
            if (payrollExceptions.length >= 4)
                break;
        }
    }
    const runApproved = Boolean(latestRun &&
        ["approved", "processed", "paid", "completed", "locked"].includes(String(latestRun.approvalStatus || latestRun.status || "").toLowerCase()));
    const payrollRun = {
        runId: latestRun?.id || null,
        periodLabel,
        payDateLabel,
        currency,
        grossAmount,
        netAmount,
        headcount: payrollHeadcount,
        cutoffSeconds,
        approved: runApproved,
        status: String(latestRun?.approvalStatus || latestRun?.status || "draft"),
        exceptions: payrollExceptions,
    };
    // 3. LEAVE REQUESTS QUEUE + 7-DAY TEAM COVER
    const pendingLeaves = leaveRequests.filter((lr) => String(lr.status).toLowerCase() === "pending");
    const focusDeptId = pendingLeaves[0]?.employee?.departmentId ||
        departments[0]?.id ||
        activeEmployees[0]?.departmentId ||
        null;
    const focusDeptName = pendingLeaves[0]?.employee?.department?.name ||
        departments.find((d) => d.id === focusDeptId)?.name ||
        "Workforce";
    const deptMembers = activeEmployees
        .filter((e) => (focusDeptId ? e.departmentId === focusDeptId : true))
        .slice(0, 8);
    const teamDots = deptMembers.map((e) => ({
        id: e.id,
        name: fullNameOf(e),
        avatarUrl: e?.user?.profile?.avatarUrl || null,
    }));
    const teamIds = new Set(teamDots.map((t) => t.id));
    const minOnShift = Math.max(1, Math.ceil(teamDots.length * 0.6));
    const booked = {};
    workdays.forEach((wd, idx) => {
        const wdMs = startOfUtcDay(wd).getTime();
        const list = [];
        for (const lr of approvedLeaves) {
            if (!teamIds.has(lr.employeeId))
                continue;
            const sMs = startOfUtcDay(new Date(lr.startDate)).getTime();
            const eMs = startOfUtcDay(new Date(lr.endDate)).getTime();
            if (wdMs >= sMs && wdMs <= eMs) {
                list.push({
                    employeeId: lr.employeeId,
                    name: fullNameOf(lr.employee),
                    why: (lr.leaveType?.name || "leave").toLowerCase(),
                });
            }
        }
        if (list.length > 0)
            booked[idx] = list;
    });
    // Compute remaining balance per employee + leaveType
    const usedLeaveByKey = new Map();
    for (const lr of approvedLeaves) {
        if (new Date(lr.startDate) >= startOfYear && lr.leaveTypeId) {
            const k = `${lr.employeeId}:${lr.leaveTypeId}`;
            usedLeaveByKey.set(k, (usedLeaveByKey.get(k) || 0) + Number(lr.days || 1));
        }
    }
    const leaveTypeAllowance = new Map();
    for (const lt of leaveTypes)
        leaveTypeAllowance.set(lt.id, Number(lt.daysPerYear || 15));
    const leaveQueue = pendingLeaves.slice(0, 8).map((lr) => {
        const sDate = startOfUtcDay(new Date(lr.startDate));
        const eDate = startOfUtcDay(new Date(lr.endDate));
        const dayIndices = [];
        workdays.forEach((wd, idx) => {
            const wdMs = startOfUtcDay(wd).getTime();
            if (wdMs >= sDate.getTime() && wdMs <= eDate.getTime()) {
                dayIndices.push(idx);
            }
        });
        const rangeStr = sDate.getTime() === eDate.getTime()
            ? fmtWeekdayNum(sDate)
            : `${fmtWeekdayNum(sDate)} – ${fmtWeekdayNum(eDate)}`;
        const allowance = lr.leaveTypeId ? leaveTypeAllowance.get(lr.leaveTypeId) ?? 15 : 15;
        const used = lr.leaveTypeId ? usedLeaveByKey.get(`${lr.employeeId}:${lr.leaveTypeId}`) ?? 0 : 0;
        const remaining = Math.max(0, Math.round(allowance - used));
        return {
            id: lr.id,
            employeeId: lr.employeeId,
            employeeName: fullNameOf(lr.employee),
            avatarUrl: lr.employee?.user?.profile?.avatarUrl || null,
            departmentName: lr.employee.department?.name || "General",
            kind: lr.leaveType?.name || "Leave",
            range: rangeStr,
            daysCount: Math.max(0.5, Number(lr.days || 1)),
            dayIndices,
            balance: `${remaining} of ${allowance} days left`,
        };
    });
    const leaveRequestsData = {
        departmentName: focusDeptName,
        minOnShift,
        team: teamDots,
        days: workdays.map((d) => fmtWeekdayNum(d)),
        booked,
        queue: leaveQueue,
    };
    // 4. ONBOARDING TRACK
    let onboardingData = {
        hasHire: false,
        hireId: null,
        hireName: "No active onboarding",
        hireRole: "All checklists complete",
        hireDepartment: "",
        hireAvatarUrl: null,
        todayIndex: 0,
        doneCount: 0,
        totalCount: 0,
        days: [],
    };
    const activeOnboarding = onboardings.find((o) => o.tasks.length > 0) || onboardings[0];
    if (activeOnboarding && activeOnboarding.tasks.length > 0) {
        const joinDate = startOfUtcDay(new Date(activeOnboarding.joiningDate));
        const dayBuckets = Array.from({ length: 5 }, (_, i) => ({
            label: fmtWeekdayNum(addDays(joinDate, i)),
            tasks: [],
        }));
        const rawDiff = Math.floor((today.getTime() - joinDate.getTime()) / DAY_MS);
        const todayIndex = Math.max(0, Math.min(4, rawDiff));
        activeOnboarding.tasks.slice(0, 15).forEach((task, idx) => {
            const bucketIdx = Math.max(0, Math.min(4, task.dueOffsetDays >= 0 ? Math.min(4, task.dueOffsetDays) : idx % 5));
            const isOverdue = bucketIdx < todayIndex && !["completed", "done", "verified"].includes(String(task.status).toLowerCase());
            const st = classifyOnboardingStatus(task.status, isOverdue);
            const ownerName = task.category === "it" || task.category === "equipment"
                ? "IT"
                : task.category === "payroll" || task.category === "document"
                    ? "People Ops"
                    : activeOnboarding.hrOwner
                        ? fullNameOf(activeOnboarding.hrOwner)
                        : "HR Ops";
            dayBuckets[bucketIdx].tasks.push({
                id: task.id,
                name: task.title,
                owner: ownerName,
                ownerUserId: activeOnboarding.hrOwner?.userId || activeOnboarding.buddy?.userId || null,
                note: task.notes || (st === "done" ? "Completed" : st === "blocked" ? "Overdue · needs action" : st === "active" ? "In progress" : "Scheduled"),
                category: task.category || "document",
                status: st,
            });
        });
        const allTasks = dayBuckets.flatMap((d) => d.tasks);
        onboardingData = {
            hasHire: true,
            hireId: activeOnboarding.id,
            hireName: activeOnboarding.candidate?.fullName || "New Hire",
            hireRole: activeOnboarding.offer?.designation?.name || "Team Member",
            hireDepartment: activeOnboarding.offer?.department?.name || "Onboarding",
            hireAvatarUrl: null,
            todayIndex,
            doneCount: allTasks.filter((t) => t.status === "done").length,
            totalCount: allTasks.length,
            days: dayBuckets,
        };
    }
    else {
        // Fallback to most recently joined employee with real profile/onboarding readiness checkpoints
        const newestEmp = activeEmployees
            .filter((e) => e.joinedAt)
            .sort((a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime())[0];
        if (newestEmp && newestEmp.joinedAt) {
            const joinDate = startOfUtcDay(new Date(newestEmp.joinedAt));
            const diff = Math.max(0, Math.min(4, Math.floor((today.getTime() - joinDate.getTime()) / DAY_MS)));
            const hasBank = Boolean(newestEmp.bankAccount);
            const hasDept = Boolean(newestEmp.departmentId);
            const hasManager = Boolean(newestEmp.managerId);
            const hasAvatar = Boolean(newestEmp?.user?.profile?.avatarUrl);
            const hasUser = Boolean(newestEmp.userId);
            const dayBuckets = [
                {
                    label: fmtWeekdayNum(joinDate),
                    tasks: [
                        {
                            id: `${newestEmp.id}-account`,
                            name: "Workspace & SSO account",
                            owner: "IT",
                            note: hasUser ? "Account provisioned" : "Pending user invite",
                            category: "it",
                            status: hasUser ? "done" : "blocked",
                        },
                        {
                            id: `${newestEmp.id}-dept`,
                            name: "Department & role setup",
                            owner: "People Ops",
                            note: hasDept ? `Assigned to ${newestEmp.department?.name || "team"}` : "Department not assigned",
                            category: "team",
                            status: hasDept ? "done" : "active",
                        },
                    ],
                },
                {
                    label: fmtWeekdayNum(addDays(joinDate, 1)),
                    tasks: [
                        {
                            id: `${newestEmp.id}-bank`,
                            name: "Payroll & bank details",
                            owner: "Finance",
                            note: hasBank ? "Bank account verified" : "Missing bank details · action needed",
                            category: "document",
                            status: hasBank ? "done" : "blocked",
                        },
                    ],
                },
                {
                    label: fmtWeekdayNum(addDays(joinDate, 2)),
                    tasks: [
                        {
                            id: `${newestEmp.id}-manager`,
                            name: "Reporting manager 1:1",
                            owner: "Manager",
                            note: hasManager ? "Reporting line active" : "Manager assignment pending",
                            category: "chat",
                            status: hasManager ? "done" : "active",
                        },
                    ],
                },
                {
                    label: fmtWeekdayNum(addDays(joinDate, 3)),
                    tasks: [
                        {
                            id: `${newestEmp.id}-profile`,
                            name: "Employee profile & photo",
                            owner: "HR Ops",
                            note: hasAvatar ? "Profile photo uploaded" : "Awaiting profile photo",
                            category: "badge",
                            status: hasAvatar ? "done" : "todo",
                        },
                    ],
                },
                {
                    label: fmtWeekdayNum(addDays(joinDate, 4)),
                    tasks: [
                        {
                            id: `${newestEmp.id}-goals`,
                            name: "30-day goals review",
                            owner: "People Ops",
                            note: diff >= 4 ? "Ready for review" : "Scheduled Day 5",
                            category: "target",
                            status: diff >= 4 ? "active" : "todo",
                        },
                    ],
                },
            ];
            const allTasks = dayBuckets.flatMap((d) => d.tasks);
            onboardingData = {
                hasHire: true,
                hireId: newestEmp.id,
                hireName: fullNameOf(newestEmp),
                hireRole: newestEmp.designation?.name || newestEmp.position || "Employee",
                hireDepartment: newestEmp.department?.name || "General",
                hireAvatarUrl: newestEmp?.user?.profile?.avatarUrl || null,
                todayIndex: diff,
                doneCount: allTasks.filter((t) => t.status === "done").length,
                totalCount: allTasks.length,
                days: dayBuckets,
            };
        }
    }
    // 5. OPEN ROLES PIPELINE
    const openRolesList = jobPostings.slice(0, 4).map((job) => {
        const pipe = [0, 0, 0, 0];
        for (const c of job.candidates) {
            const stageIdx = classifyCandidateStage(c.stage);
            if (stageIdx === 0 || stageIdx === 1 || stageIdx === 2 || stageIdx === 3) {
                pipe[stageIdx] += 1;
            }
        }
        const openedAt = job.publishedAt || job.createdAt;
        const daysOpen = Math.max(1, Math.floor((now.getTime() - new Date(openedAt).getTime()) / DAY_MS));
        return {
            id: job.id,
            title: job.title,
            team: `${job.department?.name || "General"} · ${job.location || "Remote"}`,
            manager: job.hiringManager ? fullNameOf(job.hiringManager) : "HR Team",
            managerAvatarUrl: job.hiringManager?.user?.profile?.avatarUrl || null,
            pipe,
            days: daysOpen,
        };
    });
    const openRoles = {
        openReqs: jobPostings.length,
        staleThreshold: 45,
        roles: openRolesList,
    };
    // 6. eNPS PULSE
    const { qStart, prevQStart, qLabel } = getQuarterBounds(now);
    const currentQResponses = surveyResponses.filter((r) => new Date(r.submittedAt) >= qStart);
    const prevQResponses = surveyResponses.filter((r) => new Date(r.submittedAt) >= prevQStart && new Date(r.submittedAt) < qStart);
    // If current quarter has 0 responses, show all-time survey responses so historical survey data is still live
    const activePool = currentQResponses.length > 0 ? currentQResponses : surveyResponses;
    const enpsCurrent = computeEnpsFromResponses(activePool);
    const enpsPrev = computeEnpsFromResponses(prevQResponses);
    const enps = {
        surveyTitle: latestSurvey?.title || "Employee Pulse",
        quarterLabel: qLabel,
        totalReplies: enpsCurrent.total,
        score: enpsCurrent.score,
        prevScore: enpsPrev.total > 0 ? enpsPrev.score : enpsCurrent.score,
        goal: 30,
        promoters: enpsCurrent.promoters,
        passives: enpsCurrent.passives,
        detractors: enpsCurrent.detractors,
    };
    // 7. ATTRITION TREND (Rolling 12 months)
    const months = [];
    const allValues = [];
    const voluntaryValues = [];
    const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
    for (let i = 11; i >= 0; i--) {
        const mStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        const mEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
        const windowStart = new Date(Date.UTC(mStart.getUTCFullYear(), mStart.getUTCMonth() - 11, 1));
        const yrShort = String(mStart.getUTCFullYear()).slice(-2);
        const label = i === 11 || i === 0 || mStart.getUTCMonth() === 0
            ? `${monthFmt.format(mStart)} '${yrShort}`
            : monthFmt.format(mStart);
        months.push(label);
        const exitsInWindow = exits.filter((ex) => {
            const d = new Date(ex.lastWorkingDay || ex.resignationDate);
            return d >= windowStart && d <= mEnd;
        });
        const volInWindow = exitsInWindow.filter((ex) => {
            const t = String(ex.exitType || "resignation").toLowerCase();
            return t.includes("resign") || t.includes("volunt");
        });
        const headcountAtMonth = Math.max(1, employees.filter((e) => !e.joinedAt || new Date(e.joinedAt) <= mEnd).length);
        const allPct = Math.round(((exitsInWindow.length / headcountAtMonth) * 100) * 10) / 10;
        const volPct = Math.round(((volInWindow.length / headcountAtMonth) * 100) * 10) / 10;
        allValues.push(allPct);
        voluntaryValues.push(volPct);
    }
    const attrition = {
        employeeCount: activeEmployees.length,
        months,
        all: { values: allValues, target: 12 },
        voluntary: { values: voluntaryValues, target: 9 },
    };
    // 8. ORG CHART (Interactive top 3 departments + real members + open seats)
    const leavingEmpIds = new Set(exits
        .filter((ex) => ["serving_notice", "initiated", "in_progress", "pending"].includes(String(ex.status).toLowerCase()))
        .map((ex) => ex.employeeId));
    const directReportCounts = new Map();
    for (const e of activeEmployees) {
        if (e.managerId)
            directReportCounts.set(e.managerId, (directReportCounts.get(e.managerId) || 0) + 1);
    }
    // Pick top org head (most direct reports, or earliest joined active employee)
    const sortedHeads = [...activeEmployees].sort((a, b) => {
        const diff = (directReportCounts.get(b.id) || 0) - (directReportCounts.get(a.id) || 0);
        if (diff !== 0)
            return diff;
        return (a.joinedAt ? new Date(a.joinedAt).getTime() : Infinity) - (b.joinedAt ? new Date(b.joinedAt).getTime() : Infinity);
    });
    const topHeadEmp = sortedHeads[0] || null;
    const deptBuckets = departments
        .map((dept) => {
        const members = activeEmployees.filter((e) => e.departmentId === dept.id && e.id !== topHeadEmp?.id);
        const deptJobs = jobPostings.filter((j) => j.departmentId === dept.id);
        return { dept, members, deptJobs };
    })
        .filter((b) => b.members.length > 0 || b.deptJobs.length > 0)
        .sort((a, b) => b.members.length + b.deptJobs.length - (a.members.length + a.deptJobs.length))
        .slice(0, 3);
    const colorKeys = ["blue", "pink", "teal"];
    const thirtyDaysAgo = addDays(today, -30);
    const orgTeams = deptBuckets.map((bucket, idx) => {
        const sortedMembers = [...bucket.members].sort((a, b) => (directReportCounts.get(b.id) || 0) - (directReportCounts.get(a.id) || 0));
        const leadEmp = sortedMembers[0] || topHeadEmp;
        const restMembers = sortedMembers.slice(1);
        const seats = [];
        for (const m of restMembers.slice(0, 10)) {
            const isLeaving = leavingEmpIds.has(m.id);
            const isNew = Boolean(m.joinedAt && new Date(m.joinedAt) >= thirtyDaysAgo);
            seats.push({
                kind: "person",
                id: m.id,
                name: fullNameOf(m),
                role: m.designation?.name || m.position || "Member",
                avatarUrl: m?.user?.profile?.avatarUrl || null,
                ...(isLeaving ? { note: "leaving", detail: "Serving notice period" } : isNew ? { note: "new", detail: "Joined recently" } : {}),
            });
        }
        for (const j of bucket.deptJobs.slice(0, 3)) {
            const cCount = j.candidates.length;
            seats.push({
                kind: "open",
                id: j.id,
                role: j.title,
                detail: cCount > 0 ? `${cCount} candidate${cCount === 1 ? "" : "s"} in pipeline` : "Sourcing open seat",
            });
        }
        const tenures = bucket.members
            .filter((m) => m.joinedAt)
            .map((m) => Math.max(0.1, (now.getTime() - new Date(m.joinedAt).getTime()) / (365.25 * DAY_MS)));
        const avgTenure = tenures.length > 0 ? Math.round((tenures.reduce((a, b) => a + b, 0) / tenures.length) * 10) / 10 : 0;
        const deptResponses = surveyResponses.filter((r) => r.departmentId === bucket.dept.id);
        const deptEnpsStats = computeEnpsFromResponses(deptResponses);
        return {
            id: bucket.dept.id,
            name: bucket.dept.name,
            lead: leadEmp
                ? {
                    id: leadEmp.id,
                    name: fullNameOf(leadEmp),
                    role: `${leadEmp.designation?.name || leadEmp.position || "Lead"} · ${bucket.dept.name}`,
                    avatarUrl: leadEmp?.user?.profile?.avatarUrl || null,
                }
                : { id: `lead-${bucket.dept.id}`, name: "Unassigned", role: bucket.dept.name, avatarUrl: null },
            colorKey: colorKeys[idx % 3],
            tenure: avgTenure,
            enps: deptEnpsStats.total > 0 ? deptEnpsStats.score : null,
            peopleCount: bucket.members.length,
            openSeatsCount: bucket.deptJobs.reduce((acc, j) => acc + Math.max(1, Number(j.openingsCount || 1)), 0),
            seats,
        };
    });
    const allTenures = activeEmployees
        .filter((e) => e.joinedAt)
        .map((e) => Math.max(0.1, (now.getTime() - new Date(e.joinedAt).getTime()) / (365.25 * DAY_MS)));
    const overallTenure = allTenures.length > 0 ? Math.round((allTenures.reduce((a, b) => a + b, 0) / allTenures.length) * 10) / 10 : 0;
    const orgChart = {
        orgTitle: `${tenant?.name || "Workspace"} Org`,
        head: topHeadEmp
            ? {
                id: topHeadEmp.id,
                name: fullNameOf(topHeadEmp),
                role: topHeadEmp.designation?.name || topHeadEmp.position || "Head of Operations",
                avatarUrl: topHeadEmp?.user?.profile?.avatarUrl || null,
            }
            : null,
        teams: orgTeams,
        totals: {
            people: activeEmployees.length,
            open: jobPostings.reduce((acc, j) => acc + Math.max(1, Number(j.openingsCount || 1)), 0),
            tenure: overallTenure,
            enps: enpsCurrent.total > 0 ? enpsCurrent.score : null,
        },
    };
    return {
        generatedAt: now.toISOString(),
        scopes,
        whosOut,
        payrollRun,
        leaveRequests: leaveRequestsData,
        onboarding: onboardingData,
        openRoles,
        enps,
        attrition,
        orgChart,
    };
}
async function getMeMasterHrmsWidgets(tenantId, employeeId, userId) {
    const db = prisma_js_1.rawPrisma || prisma_js_1.prisma;
    const now = new Date();
    const today = startOfUtcDay(now);
    const tomorrow = addDays(today, 1);
    let thirdDay = addDays(today, 2);
    while (thirdDay.getUTCDay() !== 5 && (thirdDay.getTime() - today.getTime()) / DAY_MS < 5) {
        thirdDay = addDays(thirdDay, 1);
    }
    if (thirdDay.getTime() === tomorrow.getTime())
        thirdDay = addDays(today, 3);
    const thirdLabel = thirdDay.getUTCDay() === 5
        ? "Friday"
        : new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(thirdDay);
    const thirtyDaysAgo = addDays(today, -29);
    const [tenant, me, myAttendance, myTasks, latestPayslip] = await Promise.all([
        db.tenant.findUnique({ where: { id: tenantId }, select: { currency: true } }),
        db.employee.findUnique({
            where: { id: employeeId },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                departmentId: true,
                position: true,
                department: { select: { id: true, name: true } },
                designation: { select: { name: true } },
                user: { select: { profile: { select: { avatarUrl: true } } } },
            },
        }),
        db.attendance.findMany({
            where: { tenantId, employeeId, date: { gte: thirtyDaysAgo, lte: today } },
            orderBy: { date: "asc" },
        }),
        db.projectTask.findMany({
            where: {
                tenantId,
                OR: [{ assignedTo: employeeId }, { assignedTo: userId }],
            },
            orderBy: { updatedAt: "desc" },
            take: 25,
        }),
        db.payslip.findFirst({
            where: { tenantId, employeeId },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        }),
    ]);
    const deptId = me?.departmentId || undefined;
    const [teamEmployees, teamLeaves] = await Promise.all([
        db.employee.findMany({
            where: { tenantId, status: { not: "terminated" }, ...(deptId ? { departmentId: deptId } : {}) },
            select: { id: true },
        }),
        db.leaveRequest.findMany({
            where: {
                tenantId,
                status: "approved",
                endDate: { gte: today },
                startDate: { lte: thirdDay },
                ...(deptId ? { employee: { departmentId: deptId } } : {}),
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        user: { select: { profile: { select: { avatarUrl: true } } } },
                    },
                },
                leaveType: { select: { name: true } },
            },
            take: 50,
        }),
    ]);
    // 1. ACTIVITY RINGS (Hours, Attendance %, Tasks)
    const attByYmd = new Map();
    for (const a of myAttendance) {
        attByYmd.set(new Date(a.date).toISOString().slice(0, 10), a);
    }
    const todayYmd = today.toISOString().slice(0, 10);
    const todayAtt = attByYmd.get(todayYmd);
    let todayHours = 0;
    if (todayAtt?.hours) {
        todayHours = Number(todayAtt.hours);
    }
    else if (todayAtt?.checkIn) {
        const endMs = todayAtt.checkOut ? new Date(todayAtt.checkOut).getTime() : now.getTime();
        todayHours = Math.max(0, (endMs - new Date(todayAtt.checkIn).getTime()) / 3600000);
    }
    todayHours = Math.round(todayHours * 10) / 10;
    const workingDaysLast30 = Array.from({ length: 30 }, (_, i) => addDays(thirtyDaysAgo, i)).filter((d) => !isWeekend(d));
    const presentDays = workingDaysLast30.filter((d) => {
        const row = attByYmd.get(d.toISOString().slice(0, 10));
        return row && String(row.status).toLowerCase() !== "absent";
    }).length;
    const attPct = workingDaysLast30.length > 0 ? Math.round((presentDays / workingDaysLast30.length) * 100) : 0;
    const totalTasks = myTasks.length;
    const completedTasks = myTasks.filter((t) => ["done", "completed", "closed"].includes(String(t.status || "").toLowerCase())).length;
    const taskGoal = Math.max(totalTasks, 1);
    // Compute real streak & 7-day mini rings
    let streak = 0;
    let bestStreak = 0;
    let running = 0;
    for (const d of workingDaysLast30) {
        const row = attByYmd.get(d.toISOString().slice(0, 10));
        if (row && String(row.status).toLowerCase() !== "absent") {
            running++;
            if (running > bestStreak)
                bestStreak = running;
        }
        else if (d.getTime() < today.getTime()) {
            running = 0;
        }
    }
    streak = running;
    const weekdayInitial = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });
    const weekdayShort = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
    let brokenLabel = null;
    const week = Array.from({ length: 7 }, (_, i) => {
        const d = addDays(today, i - 6);
        const ymd = d.toISOString().slice(0, 10);
        const row = attByYmd.get(ymd);
        const isToday = i === 6;
        const isWknd = isWeekend(d);
        let hrs = 0;
        if (row?.hours)
            hrs = Number(row.hours);
        else if (row?.checkIn) {
            const endMs = row.checkOut ? new Date(row.checkOut).getTime() : isToday ? now.getTime() : new Date(row.checkIn).getTime();
            hrs = Math.max(0, (endMs - new Date(row.checkIn).getTime()) / 3600000);
        }
        const r1 = isWknd ? (hrs > 0 ? Math.min(1.2, hrs / 8) : 0.08) : Math.min(1.25, hrs / 8);
        const r2 = row && String(row.status).toLowerCase() !== "absent" ? (String(row.status).toLowerCase() === "late" ? 0.72 : 1) : isWknd ? 0.08 : 0.05;
        const r3 = totalTasks > 0 ? Math.min(1.2, completedTasks / totalTasks) : r2;
        const broken = !isWknd && !isToday && r1 < 0.5;
        if (broken)
            brokenLabel = `Missed ${weekdayShort.format(d)}`;
        return {
            d: weekdayInitial.format(d),
            v: [Number(r1.toFixed(2)), Number(r2.toFixed(2)), Number(r3.toFixed(2))],
            ...(isToday ? { today: true } : {}),
            ...(broken ? { broken: true } : {}),
        };
    });
    // 2. TEAM WHO'S OUT
    const buildTeamPage = (label, dateObj) => {
        const dayMs = startOfUtcDay(dateObj).getTime();
        const seen = new Set();
        const people = [];
        for (const lr of teamLeaves) {
            const sMs = startOfUtcDay(new Date(lr.startDate)).getTime();
            const eMs = startOfUtcDay(new Date(lr.endDate)).getTime();
            if (dayMs >= sMs && dayMs <= eMs && !seen.has(lr.employeeId)) {
                seen.add(lr.employeeId);
                people.push({
                    id: lr.employeeId,
                    name: fullNameOf(lr.employee),
                    avatarUrl: lr.employee?.user?.profile?.avatarUrl || null,
                    reason: classifyLeaveReason(lr.leaveType?.name),
                    leaveTypeName: lr.leaveType?.name || "Leave",
                    back: fmtBackLabel(new Date(lr.endDate), today),
                });
            }
        }
        return { label, date: fmtShortDayDate(dateObj), people };
    };
    // 3. NEXT PAYROLL / LATEST PAYSLIP
    const currency = String(tenant?.currency || "INR").toUpperCase();
    const nextPayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 18, 0, 0));
    const cutoffSeconds = Math.max(0, Math.floor((nextPayDate.getTime() - now.getTime()) / 1000));
    const payPeriodLabel = latestPayslip
        ? new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(latestPayslip.periodYear, latestPayslip.periodMonth - 1, 1)))
        : new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(now);
    // 4. MY WORK TRACK (5-day tasks)
    const trackDays = Array.from({ length: 5 }, (_, i) => ({
        label: fmtWeekdayNum(addDays(today, i - 2)),
        tasks: [],
    }));
    myTasks.slice(0, 12).forEach((t, idx) => {
        const due = t.dueDate ? startOfUtcDay(new Date(t.dueDate)) : null;
        const rel = due ? Math.round((due.getTime() - today.getTime()) / DAY_MS) + 2 : idx % 5;
        const bucket = Math.max(0, Math.min(4, rel));
        const isOverdue = Boolean(due && due < today && !["done", "completed", "closed"].includes(String(t.status).toLowerCase()));
        const st = classifyOnboardingStatus(t.status, isOverdue);
        trackDays[bucket].tasks.push({
            id: t.id,
            name: t.title,
            owner: t.priority ? `${t.priority.toUpperCase()} priority` : "Assigned",
            note: due ? `Due ${fmtShortDayDate(due)}` : `Progress ${t.progress || 0}%`,
            category: "target",
            status: st,
        });
    });
    const allMyTrack = trackDays.flatMap((d) => d.tasks);
    return {
        generatedAt: now.toISOString(),
        activityRings: {
            rings: [
                { key: "hours", label: "Hours", value: todayHours, goal: 8, unit: "hr" },
                { key: "attendance", label: "Attend", value: attPct, goal: 100, unit: "%" },
                { key: "tasks", label: "Tasks", value: completedTasks, goal: taskGoal, unit: "done" },
            ],
            primaryPct: Math.min(100, Math.round((todayHours / 8) * 100)),
            streak,
            bestStreak,
            brokenLabel,
            week,
        },
        teamWhosOut: {
            staffCount: teamEmployees.length,
            pages: [
                buildTeamPage("Today", today),
                buildTeamPage("Tomorrow", tomorrow),
                buildTeamPage(thirdLabel, thirdDay),
            ],
        },
        nextPayroll: {
            hasPayslip: Boolean(latestPayslip),
            periodLabel: payPeriodLabel,
            payDateLabel: `Next pay ${fmtShortDayDate(nextPayDate)}`,
            currency,
            netSalary: Number(latestPayslip?.netSalary || 0),
            grossSalary: Number(latestPayslip?.grossSalary || 0),
            cutoffSeconds,
            status: latestPayslip?.status || "scheduled",
        },
        myTrack: {
            hasHire: allMyTrack.length > 0,
            hireId: me?.id || employeeId,
            hireName: fullNameOf(me),
            hireRole: me?.designation?.name || me?.position || "Employee",
            hireDepartment: me?.department?.name || "Workspace",
            hireAvatarUrl: me?.user?.profile?.avatarUrl || null,
            todayIndex: 2,
            doneCount: allMyTrack.filter((t) => t.status === "done").length,
            totalCount: allMyTrack.length,
            days: trackDays,
        },
    };
}
