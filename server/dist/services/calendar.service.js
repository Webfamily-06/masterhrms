"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const todos_routes_1 = require("../routes/todos.routes");
const calendar_reminder_scheduler_1 = require("./calendar-reminder.scheduler");
const permission_matcher_1 = require("../lib/permission-matcher");
const calendar_auth_1 = require("../lib/calendar-auth");
const calendar_timezone_1 = require("../lib/calendar-timezone");
const calendar_feed_helpers_1 = require("../lib/calendar-feed-helpers");
const calendar_recurrence_service_1 = require("./calendar-recurrence.service");
class CalendarService {
    /**
     * Projects a composite view of events across authoritative domain tables:
     * 1. Meetings (Phase P7)
     * 2. Training Sessions (Phase P7)
     * 3. Approved Leave Requests (Phase P3)
     * 4. Official Holidays (Phase P2)
     * 5. Ad-Hoc Calendar Events
     */
    static async getEvents(tenantId, options = {}) {
        const db = (0, tenant_context_1.getTenantDb)();
        const { userId, employeeId, roles = [], permissions = [], deniedPermissions = [], workspaceRole = "", startDate, endDate, category, isHR = false, } = options;
        const syntheticRoles = roles.length > 0 ? roles : isHR ? ["hr_admin"] : ["employee"];
        const normalizedActorRoles = syntheticRoles.map((r) => String(r).toLowerCase().trim());
        const hasRoleTenantAdmin = normalizedActorRoles.some((r) => ["super_admin", "tenant_admin", "workspace_admin", "admin", "owner"].includes(r));
        const hasRoleHrAdmin = normalizedActorRoles.some((r) => ["hr_admin", "hr_manager", "hr"].includes(r));
        const normalizedPerms = permissions.map((p) => String(p || "").toLowerCase().trim()).filter(Boolean);
        const normalizedDenied = deniedPermissions.map((p) => String(p || "").toLowerCase().trim()).filter(Boolean);
        // Strict self-service boundary: /me/calendar/events (isHR === false) must never inherit HR/Admin bypass
        const allowElevatedFeedScope = Boolean(isHR);
        const compositeActor = {
            userId: String(userId || ""),
            tenantId,
            roles: normalizedActorRoles,
            workspaceRole: String(workspaceRole || "").toLowerCase(),
            roleName: "",
            isSuperAdmin: allowElevatedFeedScope && normalizedActorRoles.includes("super_admin"),
            isTenantAdmin: allowElevatedFeedScope && hasRoleTenantAdmin,
            isHrAdmin: allowElevatedFeedScope && (isHR || hasRoleHrAdmin),
            isAdminOrHrAdmin: allowElevatedFeedScope && (isHR || hasRoleTenantAdmin || hasRoleHrAdmin),
            effectiveGranted: normalizedPerms,
            effectiveDenied: normalizedDenied,
            hasPermission: (c) => !(0, permission_matcher_1.matchesPermissionCode)(c, normalizedDenied) && (0, permission_matcher_1.matchesPermissionCode)(c, normalizedPerms),
            hasAnyPermission: (cs) => cs.some((c) => !(0, permission_matcher_1.matchesPermissionCode)(c, normalizedDenied) && (0, permission_matcher_1.matchesPermissionCode)(c, normalizedPerms)),
            isExplicitlyDenied: (c) => normalizedDenied.length > 0 && (0, permission_matcher_1.matchesPermissionCode)(c, normalizedDenied),
        };
        const tenantTimezone = await (0, calendar_feed_helpers_1.resolveTenantTimezone)(db, tenantId);
        const { teamUserIds } = userId
            ? await (0, calendar_auth_1.resolveTeamMemberUserIds)(tenantId, userId, normalizedActorRoles, db)
            : { teamUserIds: new Set() };
        const startFilter = startDate || new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
        const endFilter = endDate || new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31, 23, 59, 59, 999));
        const categoryLower = category ? String(category).trim().toLowerCase() : "all";
        const projectedLeaveIds = new Set();
        const projectedMeetingIds = new Set();
        const projectedMeetingUrls = new Set();
        const projectedMeetingSignatures = new Set();
        const events = [];
        // 1. MEETINGS PROJECTION
        if (!category || category === "all" || category === "meeting") {
            try {
                const meetingWhere = {
                    tenantId,
                    status: { not: "cancelled" },
                    startTime: { lte: endFilter },
                    endTime: { gte: startFilter },
                };
                // If not HR, employee must be organizer or invited attendee
                if (!isHR) {
                    if (employeeId) {
                        meetingWhere.OR = [
                            { organizerId: employeeId },
                            { attendees: { some: { employeeId } } },
                        ];
                    }
                    else {
                        meetingWhere.id = "__none__";
                    }
                }
                const meetings = await db.meeting.findMany({
                    where: meetingWhere,
                    include: {
                        room: true,
                    },
                    take: 100,
                });
                for (const m of meetings) {
                    projectedMeetingIds.add(String(m.id));
                    if (m.meetingUrl)
                        projectedMeetingUrls.add(String(m.meetingUrl).trim().toLowerCase());
                    projectedMeetingSignatures.add(`${String(m.title || "").trim().toLowerCase()}|${m.startTime.toISOString()}|${m.endTime.toISOString()}`);
                    events.push({
                        id: `meeting-${m.id}`,
                        title: m.title,
                        description: m.agenda || undefined,
                        category: "meeting",
                        startDate: m.startTime.toISOString(),
                        endDate: m.endTime.toISOString(),
                        allDay: false,
                        location: m.room?.name || (m.meetingUrl ? "Virtual" : m.location || undefined),
                        meetingLink: m.meetingUrl || m.room?.bookingUrl || undefined,
                        sourceDomain: "meetings",
                        sourceId: m.id,
                        linkTo: isHR ? `/hr/meetings` : `/me/meetings`,
                        status: m.status,
                        badgeColor: "bg-blue-500/15 text-blue-700 border-blue-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project meetings:", err);
            }
        }
        // 2. TRAINING SESSIONS PROJECTION
        if (!category || category === "all" || category === "training") {
            try {
                const sessionWhere = {
                    tenantId,
                    status: { not: "cancelled" },
                    startDate: { lte: endFilter },
                    endDate: { gte: startFilter },
                };
                const sessions = await db.trainingSession.findMany({
                    where: sessionWhere,
                    include: {
                        course: true,
                        attendances: employeeId ? { where: { employeeId } } : false,
                    },
                    take: 100,
                });
                for (const s of sessions) {
                    // If not HR, show if session is scheduled/open or employee is registered
                    if (!isHR && employeeId && s.attendances?.length === 0 && s.status !== "scheduled") {
                        continue;
                    }
                    events.push({
                        id: `training-${s.id}`,
                        title: `Training: ${s.title || s.course?.title || "Cohort"}`,
                        description: s.trainer ? `Trainer: ${s.trainer}` : undefined,
                        category: "training",
                        startDate: s.startDate.toISOString(),
                        endDate: s.endDate.toISOString(),
                        allDay: false,
                        location: s.location || undefined,
                        sourceDomain: "training",
                        sourceId: s.id,
                        linkTo: isHR ? `/hr/training/sessions` : `/me/training/sessions`,
                        status: s.status,
                        badgeColor: "bg-purple-500/15 text-purple-700 border-purple-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project training sessions:", err);
            }
        }
        // 3. APPROVED LEAVES PROJECTION
        if (!category || category === "all" || category === "leave") {
            try {
                const leaveWhere = {
                    tenantId,
                    status: "approved",
                    startDate: { lte: endFilter },
                    endDate: { gte: startFilter },
                };
                // If not HR, strictly isolate to employee's own leave
                if (!isHR) {
                    if (employeeId) {
                        leaveWhere.employeeId = employeeId;
                    }
                    else {
                        leaveWhere.id = "__none__"; // No employeeId, do not show colleague leaves
                    }
                }
                const leaves = await db.leaveRequest.findMany({
                    where: leaveWhere,
                    include: {
                        employee: true,
                        leaveType: true,
                    },
                    take: 150,
                });
                for (const l of leaves) {
                    projectedLeaveIds.add(l.id);
                    const empName = l.employee ? `${l.employee.firstName} ${l.employee.lastName}` : "Employee";
                    const title = isHR ? `Leave: ${empName} (${l.leaveType?.name || "Leave"})` : `My Leave: ${l.leaveType?.name || "Leave"}`;
                    events.push({
                        id: `leave-${l.id}`,
                        title,
                        description: l.reason || undefined,
                        category: "leave",
                        startDate: l.startDate.toISOString(),
                        endDate: l.endDate.toISOString(),
                        allDay: true,
                        sourceDomain: "leave",
                        sourceId: l.id,
                        linkTo: isHR ? `/hr/leave/applications` : `/me/leave/applications`,
                        status: l.status,
                        badgeColor: "bg-amber-500/15 text-amber-700 border-amber-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project leaves:", err);
            }
        }
        // 4. OFFICIAL HOLIDAYS PROJECTION
        if (!category || category === "all" || category === "holiday") {
            try {
                // Resolve employee branch if employee context
                let employeeBranchId = null;
                if (!isHR && employeeId) {
                    const emp = await db.employee.findUnique({
                        where: { id: employeeId },
                        select: { branchId: true },
                    });
                    employeeBranchId = emp?.branchId || null;
                }
                const holidayWhere = {
                    tenantId,
                    status: "active",
                    date: { gte: startFilter, lte: endFilter },
                };
                const holidays = await db.holiday.findMany({
                    where: holidayWhere,
                    orderBy: { date: "asc" },
                    take: 200,
                });
                // Load holiday types for badge colors if available
                const holidayTypes = await db.holidayType.findMany({
                    where: { tenantId },
                    select: { name: true, color: true },
                }).catch(() => []);
                const colorMap = new Map();
                for (const t of holidayTypes) {
                    if (t?.name)
                        colorMap.set(String(t.name).toLowerCase(), t.color || "#10b981");
                }
                for (const h of holidays) {
                    // If branch-restricted, check if applicable to this employee
                    if (!(0, calendar_feed_helpers_1.holidayAppliesToBranch)(h.branchIds, employeeBranchId, isHR)) {
                        continue; // Skip holiday not applicable to employee's branch
                    }
                    const hDate = new Date(h.date);
                    const typeColor = colorMap.get((h.type || "").toLowerCase()) || "#10b981";
                    events.push({
                        id: `holiday-${h.id}`,
                        title: `Holiday: ${h.name}`,
                        description: h.description || undefined,
                        category: "holiday",
                        startDate: hDate.toISOString(),
                        endDate: hDate.toISOString(),
                        allDay: true,
                        sourceDomain: "organization",
                        sourceId: h.id,
                        linkTo: isHR ? `/hr/organization/holidays` : `/me/organization/holidays`,
                        status: h.status || "active",
                        badgeColor: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project holidays:", err);
            }
        }
        // 5. EMPLOYEE BIRTHDAYS PROJECTION
        if (!category || category === "all" || category === "birthday" || category === "Birthday") {
            try {
                const employees = await db.employee.findMany({
                    where: {
                        tenantId,
                        status: "active",
                        dateOfBirth: { not: null },
                    },
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        ...(isHR ? { email: true } : {}),
                        dateOfBirth: true,
                        position: true,
                        department: {
                            select: { name: true },
                        },
                        user: {
                            select: {
                                id: true,
                                profile: {
                                    select: {
                                        avatarUrl: true,
                                    },
                                },
                            },
                        },
                    },
                    take: isHR ? 300 : 150,
                });
                // Also fetch profile avatars for employees by email only when running in HR scope
                const emailsNeedingAvatar = isHR
                    ? employees
                        .filter((e) => !e.user?.profile?.avatarUrl && e.email)
                        .map((e) => String(e.email).toLowerCase())
                    : [];
                const emailAvatarMap = {};
                if (emailsNeedingAvatar.length > 0) {
                    const profiles = await db.profile.findMany({
                        where: {
                            tenantId,
                            email: { in: emailsNeedingAvatar },
                            avatarUrl: { not: null },
                        },
                        select: { email: true, avatarUrl: true },
                    });
                    for (const p of profiles) {
                        if (p.email && p.avatarUrl) {
                            emailAvatarMap[p.email.toLowerCase()] = p.avatarUrl;
                        }
                    }
                }
                const startYear = startFilter.getUTCFullYear();
                const endYear = endFilter.getUTCFullYear();
                for (const emp of employees) {
                    if (!emp.dateOfBirth)
                        continue;
                    const dob = new Date(emp.dateOfBirth);
                    const dobMonth = dob.getUTCMonth(); // 0-11
                    const dobDate = dob.getUTCDate(); // 1-31
                    const avatarUrl = emp.user?.profile?.avatarUrl ||
                        (isHR && emp.email ? emailAvatarMap[String(emp.email).toLowerCase()] : null) ||
                        null;
                    const initials = ((emp.firstName?.[0] || "") + (emp.lastName?.[0] || "")).toUpperCase() || "BD";
                    // Generate birthday occurrences for each year in the requested range
                    for (let yr = startYear; yr <= endYear; yr++) {
                        let occMonth = dobMonth;
                        let occDay = dobDate;
                        // Leap-year policy: if born on Feb 29 and yr is not a leap year, celebrate on Feb 28
                        if (dobMonth === 1 && dobDate === 29) {
                            const isLeap = (yr % 4 === 0 && yr % 100 !== 0) || (yr % 400 === 0);
                            occDay = isLeap ? 29 : 28;
                        }
                        const yyyy = String(yr);
                        const mm = String(occMonth + 1).padStart(2, "0");
                        const dd = String(occDay).padStart(2, "0");
                        const dateStr = `${yyyy}-${mm}-${dd}T00:00:00.000Z`;
                        const occDate = new Date(dateStr);
                        if (occDate >= startFilter && occDate <= endFilter) {
                            const fullName = `${emp.firstName} ${emp.lastName}`.trim();
                            const deptInfo = emp.department?.name ? ` (${emp.department.name})` : (emp.position ? ` (${emp.position})` : "");
                            events.push({
                                id: `birthday-${emp.id}-${yr}`,
                                title: `Birthday: ${fullName}${deptInfo}`,
                                description: `Annual birthday celebration for ${fullName}.${emp.department?.name ? ` Department: ${emp.department.name}.` : ""}`,
                                category: "birthday",
                                startDate: dateStr,
                                endDate: dateStr,
                                allDay: true,
                                sourceDomain: "organization",
                                sourceId: emp.id,
                                linkTo: isHR ? `/hr/employees` : `/me/organization`,
                                status: "active",
                                badgeColor: "bg-rose-500/15 text-rose-700 border-rose-500/30",
                                avatarUrl,
                                employeeName: fullName,
                                employeeInitials: initials,
                            });
                        }
                    }
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project employee birthdays:", err);
            }
        }
        // 6. EMPLOYEE WORK ANNIVERSARIES PROJECTION
        if (!category || category === "all" || category === "anniversary" || category === "Anniversary") {
            try {
                const employees = await db.employee.findMany({
                    where: {
                        tenantId,
                        status: "active",
                        joinedAt: { not: null },
                    },
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        joinedAt: true,
                        position: true,
                        department: {
                            select: { name: true },
                        },
                        user: {
                            select: {
                                id: true,
                                profile: {
                                    select: {
                                        avatarUrl: true,
                                    },
                                },
                            },
                        },
                    },
                    take: isHR ? 300 : 150,
                });
                const startYear = startFilter.getUTCFullYear();
                const endYear = endFilter.getUTCFullYear();
                for (const emp of employees) {
                    if (!emp.joinedAt)
                        continue;
                    const joined = new Date(emp.joinedAt);
                    const joinYear = joined.getUTCFullYear();
                    const joinMonth = joined.getUTCMonth();
                    const joinDate = joined.getUTCDate();
                    const avatarUrl = emp.user?.profile?.avatarUrl || null;
                    const initials = ((emp.firstName?.[0] || "") + (emp.lastName?.[0] || "")).toUpperCase() || "WA";
                    for (let yr = Math.max(startYear, joinYear + 1); yr <= endYear; yr++) {
                        const yearsCount = yr - joinYear;
                        if (yearsCount <= 0)
                            continue;
                        let occDay = joinDate;
                        // Leap-year rule: if joined on Feb 29 and yr is not a leap year, celebrate on Feb 28
                        if (joinMonth === 1 && joinDate === 29) {
                            const isLeap = (yr % 4 === 0 && yr % 100 !== 0) || (yr % 400 === 0);
                            occDay = isLeap ? 29 : 28;
                        }
                        const yyyy = String(yr);
                        const mm = String(joinMonth + 1).padStart(2, "0");
                        const dd = String(occDay).padStart(2, "0");
                        const dateStr = `${yyyy}-${mm}-${dd}T00:00:00.000Z`;
                        const occDate = new Date(dateStr);
                        if (occDate >= startFilter && occDate <= endFilter) {
                            const fullName = `${emp.firstName} ${emp.lastName}`.trim();
                            const suffix = ["th", "st", "nd", "rd"][(yearsCount % 100 - 20) % 10] || ["th", "st", "nd", "rd"][yearsCount % 100] || "th";
                            const milestoneLabel = isHR || emp.id === employeeId ? `${yearsCount}${suffix} Work Anniversary (Joined ${joinYear})` : `${yearsCount}${suffix} Work Anniversary`;
                            events.push({
                                id: `anniversary-${emp.id}-${yr}`,
                                title: `Work Anniversary: ${fullName} (${yearsCount}${suffix})`,
                                description: `${fullName} is celebrating their ${milestoneLabel}.${emp.department?.name ? ` Department: ${emp.department.name}.` : ""}`,
                                category: "anniversary",
                                startDate: dateStr,
                                endDate: dateStr,
                                allDay: true,
                                sourceDomain: "organization",
                                sourceId: emp.id,
                                linkTo: isHR ? `/hr/employees` : `/me/organization`,
                                status: "active",
                                badgeColor: "bg-teal-500/15 text-teal-700 border-teal-500/30",
                                avatarUrl,
                                employeeName: fullName,
                                employeeInitials: initials,
                            });
                        }
                    }
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project employee work anniversaries:", err);
            }
        }
        // 7. CANDIDATE INTERVIEWS PROJECTION
        if (!category || category === "all" || category === "interview" || category === "Interview") {
            try {
                const interviewWhere = {
                    tenantId,
                    status: { notIn: ["cancelled", "deleted"] },
                    scheduledAt: { gte: startFilter, lte: endFilter },
                };
                if (!isHR) {
                    if (employeeId) {
                        interviewWhere.interviewerId = employeeId;
                    }
                    else {
                        interviewWhere.id = "__none__";
                    }
                }
                const interviews = await db.jobCandidateInterview.findMany({
                    where: interviewWhere,
                    include: {
                        candidate: {
                            select: {
                                id: true,
                                fullName: true,
                                email: true,
                                jobPosting: { select: { title: true } },
                            },
                        },
                        interviewer: {
                            select: {
                                id: true,
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                    take: 100,
                });
                for (const intv of interviews) {
                    const candName = intv.candidate?.fullName || "Candidate";
                    const jobTitle = intv.candidate?.jobPosting?.title ? ` - ${intv.candidate.jobPosting.title}` : "";
                    const interviewerName = intv.interviewer ? `${intv.interviewer.firstName} ${intv.interviewer.lastName}`.trim() : "Unassigned";
                    const startTime = new Date(intv.scheduledAt);
                    const endTime = new Date(startTime.getTime() + (intv.durationMinutes || 45) * 60000);
                    events.push({
                        id: `interview-${intv.id}`,
                        title: `Interview: ${candName} (${intv.roundName || intv.interviewType})${jobTitle}`,
                        description: `Candidate: ${candName}\nStage: ${intv.roundName || intv.interviewType} (Round ${intv.roundNumber})\nInterviewer: ${interviewerName}\nMode: ${intv.mode}${intv.notes ? `\nNotes: ${intv.notes}` : ""}`,
                        category: "interview",
                        startDate: startTime.toISOString(),
                        endDate: endTime.toISOString(),
                        allDay: false,
                        location: intv.meetingLink || intv.mode || "Virtual",
                        meetingLink: intv.meetingLink || undefined,
                        sourceDomain: "recruitment",
                        sourceId: intv.id,
                        linkTo: isHR ? `/hr/recruitment/interviews` : `/me/interviews`,
                        status: intv.status,
                        badgeColor: "bg-cyan-500/15 text-cyan-700 border-cyan-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project candidate interviews:", err);
            }
        }
        // 8. CANDIDATE ONBOARDING PROJECTION
        if (!category || category === "all" || category === "onboarding" || category === "Onboarding") {
            try {
                const onboardingWhere = {
                    tenantId,
                    status: { notIn: ["dropped", "cancelled"] },
                    joiningDate: { gte: startFilter, lte: endFilter },
                };
                if (!isHR) {
                    if (employeeId) {
                        onboardingWhere.OR = [
                            { buddyId: employeeId },
                            { hrOwnerId: employeeId },
                        ];
                    }
                    else {
                        onboardingWhere.id = "__none__";
                    }
                }
                const onboardings = await db.candidateOnboarding.findMany({
                    where: onboardingWhere,
                    include: {
                        candidate: {
                            select: {
                                id: true,
                                fullName: true,
                                email: true,
                                jobPosting: { select: { title: true } },
                            },
                        },
                        hrOwner: {
                            select: { firstName: true, lastName: true },
                        },
                        buddy: {
                            select: { firstName: true, lastName: true },
                        },
                    },
                    take: 100,
                });
                for (const ob of onboardings) {
                    const candName = ob.candidate?.fullName || "Candidate";
                    const jobTitle = ob.candidate?.jobPosting?.title ? ` - ${ob.candidate.jobPosting.title}` : "";
                    const joinDate = new Date(ob.joiningDate);
                    const isCompleted = ob.status === "completed";
                    events.push({
                        id: `onboarding-${ob.id}`,
                        title: isCompleted ? `Joined: ${candName}${jobTitle}` : `Onboarding Joining: ${candName}${jobTitle}`,
                        description: `Candidate Joining Date: ${joinDate.toISOString().split("T")[0]}\nStatus: ${ob.status}${ob.buddy ? `\nAssigned Buddy: ${ob.buddy.firstName} ${ob.buddy.lastName}` : ""}${ob.hrOwner ? `\nHR Owner: ${ob.hrOwner.firstName} ${ob.hrOwner.lastName}` : ""}`,
                        category: "onboarding",
                        startDate: joinDate.toISOString(),
                        endDate: joinDate.toISOString(),
                        allDay: true,
                        sourceDomain: "recruitment",
                        sourceId: ob.id,
                        linkTo: isHR ? `/hr/recruitment/onboarding` : `/me/onboarding`,
                        status: ob.status,
                        badgeColor: "bg-fuchsia-500/15 text-fuchsia-700 border-fuchsia-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project candidate onboardings:", err);
            }
        }
        // 9. AD-HOC & SYNCED CALENDAR EVENTS (Supports all custom/synced module categories; deduplicates hrms_leave)
        const nonCalendarOnlyDomains = new Set(["birthday", "anniversary", "interview", "onboarding", "training"]);
        if (!category || categoryLower === "all" || !nonCalendarOnlyDomains.has(categoryLower)) {
            try {
                const eventWhere = {
                    tenantId,
                    status: { not: "cancelled" },
                    startDate: { lte: endFilter },
                    endDate: { gte: startFilter },
                };
                if (category && !["all", "event", "events", "calendar"].includes(categoryLower)) {
                    if (categoryLower === "projects" || categoryLower === "project") {
                        eventWhere.AND = [
                            ...(eventWhere.AND || []),
                            {
                                OR: [
                                    { category: { in: ["projects", "project", "project_deadline", "project_task", "project_milestone", "project_sprint"] } },
                                    { sourceModule: { in: ["project_deadline", "project_task", "project_milestone", "project_sprint"] } },
                                ],
                            },
                        ];
                    }
                    else if (categoryLower === "crm") {
                        eventWhere.AND = [
                            ...(eventWhere.AND || []),
                            { OR: [{ category: { in: ["crm", "crm_deal"] } }, { sourceModule: "crm_deal" }] },
                        ];
                    }
                    else if (categoryLower === "helpdesk") {
                        eventWhere.AND = [
                            ...(eventWhere.AND || []),
                            { OR: [{ category: { in: ["helpdesk", "helpdesk_ticket"] } }, { sourceModule: "helpdesk_ticket" }] },
                        ];
                    }
                    else {
                        eventWhere.category = String(category);
                    }
                }
                const orFilters = [
                    { visibility: "organization" },
                    { category: { in: ["organization", "company", "all-hands", "holiday"] } },
                ];
                if (userId) {
                    orFilters.push({ userId }, { shares: { some: { recipientId: userId } } }, { description: { contains: `[SharedWith:${userId}]` } });
                }
                if (compositeActor.isAdminOrHrAdmin) {
                    orFilters.push({ visibility: { not: "private" } });
                }
                else if (teamUserIds.size > 0) {
                    orFilters.push({
                        AND: [{ visibility: "team" }, { userId: { in: Array.from(teamUserIds) } }],
                    });
                }
                eventWhere.OR = orFilters;
                const customEvents = await db.calendarEvent.findMany({
                    where: eventWhere,
                    include: { shares: true },
                    orderBy: { startDate: "asc" },
                    take: 250,
                });
                for (const ce of customEvents) {
                    if (ce.sourceModule === "hrms_leave" &&
                        ce.sourceId &&
                        projectedLeaveIds.has(String(ce.sourceId))) {
                        continue; // Canonical LeaveRequest projection already emitted
                    }
                    if ((ce.sourceModule === "hr_meeting" ||
                        ce.sourceModule === "meeting" ||
                        ce.sourceModule === "chat_meeting") &&
                        ce.sourceId &&
                        projectedMeetingIds.has(String(ce.sourceId))) {
                        continue;
                    }
                    const ceCatLower = String(ce.category || "").trim().toLowerCase();
                    if (ceCatLower === "meeting" || ceCatLower === "meetings") {
                        const ceUrl = ce.meetingLink ? String(ce.meetingLink).trim().toLowerCase() : "";
                        const ceSig = `${String(ce.title || "").trim().toLowerCase()}|${new Date(ce.startDate).toISOString()}|${new Date(ce.endDate).toISOString()}`;
                        if ((ceUrl && projectedMeetingUrls.has(ceUrl)) || projectedMeetingSignatures.has(ceSig)) {
                            // Remove the read-only Meeting projection so the full CalendarEvent takes precedence without duplicates
                            const dupIdx = events.findIndex((ev) => ev.sourceDomain === "meetings" &&
                                ((ceUrl && ev.meetingLink?.trim().toLowerCase() === ceUrl) ||
                                    `${String(ev.title || "").trim().toLowerCase()}|${ev.startDate}|${ev.endDate}` === ceSig));
                            if (dupIdx !== -1) {
                                events.splice(dupIdx, 1);
                            }
                        }
                    }
                    const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(ce.description);
                    const allowed = userId
                        ? (0, calendar_auth_1.canUserAccessCalendarEvent)({
                            event: ce,
                            metaShares: meta.shares,
                            actor: compositeActor,
                            teamMemberUserIds: teamUserIds,
                        })
                        : String(ce.visibility || "").toLowerCase() === "organization";
                    if (!allowed)
                        continue;
                    const domain = ce.sourceModule === "project_deadline" || ce.sourceModule === "project_task" || ce.sourceModule === "project_milestone" || ce.sourceModule === "project_sprint"
                        ? "projects"
                        : ce.sourceModule === "crm_deal"
                            ? "crm"
                            : ce.sourceModule === "helpdesk_ticket"
                                ? "helpdesk"
                                : ce.sourceModule === "hrms_leave"
                                    ? "leave"
                                    : "calendar";
                    events.push({
                        id: `event-${ce.id}`,
                        title: ce.title,
                        description: meta.cleanDescription || undefined,
                        category: ce.category || "event",
                        startDate: new Date(ce.startDate).toISOString(),
                        endDate: new Date(ce.endDate).toISOString(),
                        allDay: ce.allDay,
                        location: ce.location || undefined,
                        meetingLink: ce.meetingLink || undefined,
                        sourceDomain: domain,
                        sourceId: ce.id,
                        linkTo: ce.sourceUrl || (isHR ? `/hr/calendar` : `/me/calendar`),
                        status: ce.status,
                        badgeColor: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project custom events:", err);
            }
        }
        // 10. TODO & TASKS PROJECTION (Strict private isolation — HR/Admins cannot see employees' personal Todos)
        if (!category || category === "all" || category === "todo" || category === "task") {
            try {
                const todoWhere = {
                    tenantId,
                    OR: [
                        { dueDate: { gte: startFilter, lte: endFilter } },
                        { dueDate: null },
                    ],
                };
                const participantFilters = [];
                if (userId) {
                    participantFilters.push({ userId }, { description: { contains: `[Assignee:${userId}]` } }, { description: { contains: `"id":"${userId}"` } });
                }
                if (employeeId) {
                    participantFilters.push({ description: { contains: `[Assignee:${employeeId}]` } }, { description: { contains: `"id":"${employeeId}"` } });
                }
                if (participantFilters.length > 0) {
                    todoWhere.AND = [
                        ...(todoWhere.AND || []),
                        { OR: participantFilters },
                    ];
                }
                else {
                    todoWhere.id = "__none__";
                }
                const todos = await db.workspaceTodo.findMany({
                    where: todoWhere,
                    include: {
                        user: {
                            select: {
                                id: true,
                                email: true,
                                profile: {
                                    select: { fullName: true, avatarUrl: true },
                                },
                            },
                        },
                    },
                    take: 200,
                });
                for (const t of todos) {
                    const meta = (0, todos_routes_1.parseTodoMeta)(t.description);
                    if (meta.isTrash) {
                        continue;
                    }
                    const isCreator = Boolean(userId && t.userId === userId);
                    const isPrimaryAssignee = (userId && meta.assignee?.id === userId) ||
                        (employeeId && meta.assignee?.id === employeeId);
                    const isMultiAssignee = Array.isArray(meta.assignees) && meta.assignees.some((a) => (userId && a.id === userId) || (employeeId && a.id === employeeId));
                    if (!isCreator && !isPrimaryAssignee && !isMultiAssignee) {
                        continue;
                    }
                    let taskStartDate = null;
                    let taskEndDate = null;
                    if (meta.startDate) {
                        const parsedStart = new Date(meta.startDate);
                        if (!isNaN(parsedStart.getTime())) {
                            taskStartDate = parsedStart;
                        }
                    }
                    if (t.dueDate) {
                        const parsedDue = new Date(t.dueDate);
                        if (!isNaN(parsedDue.getTime())) {
                            taskEndDate = parsedDue;
                        }
                    }
                    // Rule: If task has no valid schedule (neither start date nor due date), do not generate fabricated dates!
                    if (!taskStartDate && !taskEndDate) {
                        continue;
                    }
                    // Rule: If only dueDate exists, start date = dueDate (all-day event on dueDate)
                    if (!taskStartDate && taskEndDate) {
                        taskStartDate = taskEndDate;
                    }
                    // Rule: If only startDate exists, end date = startDate (all-day event on startDate)
                    if (taskStartDate && !taskEndDate) {
                        taskEndDate = taskStartDate;
                    }
                    // In case startDate > endDate, skip invalid range
                    if (taskStartDate.getTime() > taskEndDate.getTime()) {
                        continue;
                    }
                    // Check window overlap [startFilter, endFilter]
                    if (taskEndDate.getTime() < startFilter.getTime() || taskStartDate.getTime() > endFilter.getTime()) {
                        continue;
                    }
                    const assigneeName = meta.assignee?.name || undefined;
                    const status = t.completed ? "completed" : "pending";
                    const linkTo = isHR ? `/hr/todo?taskId=${t.id}` : `/me/todo?taskId=${t.id}`;
                    events.push({
                        id: `todo-${t.id}`,
                        title: `Task: ${t.title}`,
                        description: meta.cleanDescription || undefined,
                        category: "todo",
                        startDate: taskStartDate.toISOString(),
                        endDate: taskEndDate.toISOString(),
                        allDay: true,
                        sourceDomain: "todo",
                        sourceId: t.id,
                        linkTo,
                        status,
                        badgeColor: "bg-sky-500/15 text-sky-700 border-sky-500/30",
                        employeeName: assigneeName,
                        isExternal: true,
                        userPermission: "view",
                        priority: t.priority,
                        progress: meta.progress || (t.completed ? 100 : 0),
                        completed: t.completed,
                    });
                }
            }
            catch (err) {
                console.warn("CalendarService: Failed to project todos:", err);
            }
        }
        // Sort by startDate ascending
        return events.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    }
    /**
     * Creates an ad-hoc calendar event with validated timezone, visibility, and optional canonical shares.
     */
    static async createEvent(tenantId, userId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        const tenantTz = await (0, calendar_feed_helpers_1.resolveTenantTimezone)(db, tenantId);
        const effectiveTz = data.timezone && (0, calendar_timezone_1.isValidIanaTimezone)(data.timezone)
            ? data.timezone.trim()
            : (0, calendar_timezone_1.resolveEffectiveTimezone)(undefined, tenantTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const safeVisibility = ["private", "team", "organization"].includes(String(data.visibility || "").toLowerCase())
            ? String(data.visibility).toLowerCase()
            : "team";
        const uniqueRecipientIds = Array.from(new Set((data.recipientIds || []).map((r) => String(r || "").trim()).filter(Boolean)));
        const execCreate = async (tx) => {
            const created = await tx.calendarEvent.create({
                data: {
                    tenantId,
                    userId,
                    title: data.title,
                    description: data.description,
                    startDate: data.startDate,
                    endDate: data.endDate,
                    allDay: data.allDay ?? false,
                    category: data.category || "general",
                    location: data.location,
                    visibility: safeVisibility,
                    timezone: effectiveTz,
                },
            });
            if (uniqueRecipientIds.length > 0 && typeof tx.calendarEventShare?.createMany === "function") {
                await tx.calendarEventShare.createMany({
                    data: uniqueRecipientIds.map((recipientId) => ({
                        eventId: created.id,
                        recipientId,
                        permission: "view",
                        rsvpStatus: "pending",
                        sharedBy: userId,
                    })),
                });
            }
            return created;
        };
        if (typeof db.$transaction === "function") {
            return await db.$transaction(async (tx) => execCreate(tx));
        }
        return await execCreate(db);
    }
    /**
     * Deletes or scopes-out an ad-hoc/recurring calendar event after strict ownership / private / RBAC validation.
     */
    static async deleteEvent(tenantId, eventId, userId, actorOrIsHR, options) {
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.calendarEvent.findFirst({
            where: { id: eventId, tenantId },
            include: { shares: true },
        });
        if (!existing) {
            const err = new Error("Event not found");
            err.statusCode = 404;
            err.code = "EVENT_NOT_FOUND";
            throw err;
        }
        if (typeof actorOrIsHR === "object" && actorOrIsHR !== null) {
            const meta = (0, calendar_reminder_scheduler_1.parseCalendarMetadata)(existing.description);
            const authRes = (0, calendar_auth_1.canUserMutateCalendarEvent)({
                actor: actorOrIsHR,
                event: existing,
                metaShares: meta.shares,
                action: "delete",
            });
            if (!authRes.allowed) {
                const err = new Error(authRes.reason || "Access Denied");
                err.statusCode = 403;
                err.code = authRes.code || "CALENDAR_MUTATION_FORBIDDEN";
                throw err;
            }
        }
        else if (!actorOrIsHR && existing.userId !== userId) {
            const err = new Error("Access Denied: You can only delete your own calendar events.");
            err.statusCode = 403;
            err.code = "CALENDAR_MUTATION_FORBIDDEN";
            throw err;
        }
        else if (actorOrIsHR && existing.visibility === "private" && existing.userId !== userId) {
            const err = new Error("Private calendar events cannot be deleted by other administrators.");
            err.statusCode = 403;
            err.code = "PRIVATE_EVENT_FORBIDDEN";
            throw err;
        }
        const rawScope = options?.recurrenceScope ? String(options.recurrenceScope).trim() : "";
        const isVirtual = Boolean(options?.rawId?.startsWith("rec-"));
        const effectiveScope = rawScope && ["this_occurrence", "this_and_following", "entire_series"].includes(rawScope)
            ? rawScope
            : isVirtual && existing.recurrenceRule
                ? "this_occurrence"
                : "entire_series";
        let targetOccDate;
        if (options?.occurrenceDate) {
            const parsed = new Date(options.occurrenceDate);
            if (!isNaN(parsed.getTime()))
                targetOccDate = parsed;
        }
        if (existing.recurrenceRule && effectiveScope === "this_occurrence" && (targetOccDate || existing.startDate)) {
            const origDate = targetOccDate || existing.startDate;
            const runSingleDelete = async (tx) => {
                const existingExc = await tx.calendarEvent.findFirst({
                    where: { tenantId, recurringSeriesId: existing.id, originalStartTime: origDate },
                });
                if (existingExc) {
                    const updatedExc = await tx.calendarEvent.update({
                        where: { id: existingExc.id },
                        data: {
                            status: "deleted",
                            description: `${existingExc.description || ""}\n<!--EXDATE:deleted-->`.trim(),
                            cancelledAt: new Date(),
                            cancelledById: userId,
                        },
                    });
                    if (typeof tx.calendarEventReminder?.updateMany === "function") {
                        await tx.calendarEventReminder.updateMany({
                            where: { eventId: existingExc.id, status: { in: ["pending", "retryable_failure", "processing"] } },
                            data: { status: "failed", nextRetryAt: null, lastError: "Occurrence deleted" },
                        });
                    }
                    return updatedExc;
                }
                const durMs = Math.max(3600000, existing.endDate.getTime() - existing.startDate.getTime());
                return await tx.calendarEvent.create({
                    data: {
                        tenantId,
                        userId: existing.userId,
                        title: existing.title,
                        description: `${existing.description || ""}\n<!--EXDATE:deleted-->`.trim(),
                        startDate: origDate,
                        endDate: new Date(origDate.getTime() + durMs),
                        allDay: existing.allDay,
                        category: existing.category,
                        location: existing.location,
                        meetingLink: existing.meetingLink,
                        status: "deleted",
                        visibility: existing.visibility,
                        timezone: existing.timezone,
                        recurringSeriesId: existing.id,
                        originalStartTime: origDate,
                        cancelledAt: new Date(),
                        cancelledById: userId,
                    },
                });
            };
            if (typeof db.$transaction === "function") {
                await db.$transaction(async (tx) => runSingleDelete(tx));
            }
            else {
                await runSingleDelete(db);
            }
            return { ...existing, deletedScope: "this_occurrence" };
        }
        if (existing.recurrenceRule && effectiveScope === "this_and_following" && targetOccDate && targetOccDate.getTime() > existing.startDate.getTime()) {
            const previousSeriesUntil = new Date(targetOccDate.getTime() - 1000);
            const parsedRule = calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(existing.recurrenceRule);
            const truncatedRule = parsedRule
                ? calendar_recurrence_service_1.CalendarRecurrenceService.buildRule({
                    frequency: parsedRule.frequency,
                    interval: parsedRule.interval,
                    byDays: parsedRule.byDays,
                    until: previousSeriesUntil,
                })
                : existing.recurrenceRule;
            const runTruncate = async (tx) => {
                await tx.calendarEvent.update({
                    where: { id: existing.id },
                    data: {
                        recurrenceUntil: previousSeriesUntil,
                        recurrenceEndType: "until",
                        recurrenceRule: truncatedRule,
                    },
                });
                await tx.calendarEvent.deleteMany({
                    where: {
                        tenantId,
                        recurringSeriesId: existing.id,
                        originalStartTime: { gte: targetOccDate },
                    },
                });
            };
            if (typeof db.$transaction === "function") {
                await db.$transaction(async (tx) => runTruncate(tx));
            }
            else {
                await runTruncate(db);
            }
            return { ...existing, deletedScope: "this_and_following" };
        }
        // entire_series (or split point at/before master startDate): delete child exceptions first since schema FK lacks onDelete: Cascade
        const runFullDelete = async (tx) => {
            if (existing.recurrenceRule && !existing.recurringSeriesId && typeof tx.calendarEvent?.deleteMany === "function") {
                await tx.calendarEvent.deleteMany({
                    where: { tenantId, recurringSeriesId: existing.id, id: { not: existing.id } },
                });
            }
            await tx.calendarEvent.delete({ where: { id: existing.id } });
        };
        if (typeof db.$transaction === "function") {
            await db.$transaction(async (tx) => runFullDelete(tx));
        }
        else {
            await runFullDelete(db);
        }
        return existing;
    }
}
exports.CalendarService = CalendarService;
