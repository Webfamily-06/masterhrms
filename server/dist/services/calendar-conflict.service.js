"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarConflictService = exports.CalendarConflictValidationError = void 0;
const prisma_1 = require("../prisma");
const calendar_recurrence_service_1 = require("./calendar-recurrence.service");
const calendar_feed_helpers_1 = require("../lib/calendar-feed-helpers");
const calendar_timezone_1 = require("../lib/calendar-timezone");
class CalendarConflictValidationError extends Error {
    statusCode;
    code;
    constructor(message, statusCode = 400, code = "INVALID_DATE") {
        super(message);
        this.name = "CalendarConflictValidationError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.CalendarConflictValidationError = CalendarConflictValidationError;
class CalendarConflictService {
    /**
     * Checks for overlapping events for requested attendees and rooms
     */
    static async checkConflicts(params) {
        const { tenantId, callerUserId, eventId, excludeEventId, startDate, endDate, attendeeIds = [], roomId } = params;
        const effectiveExcludeId = eventId || excludeEventId;
        const attendeeConflicts = [];
        let roomConflict = null;
        if (!(startDate instanceof Date) ||
            isNaN(startDate.getTime()) ||
            !(endDate instanceof Date) ||
            isNaN(endDate.getTime())) {
            throw new CalendarConflictValidationError("Valid startDate and endDate are required.", 400, "INVALID_DATE");
        }
        const startMs = startDate.getTime();
        const endMs = endDate.getTime();
        if (endMs <= startMs) {
            throw new CalendarConflictValidationError("endDate must be later than startDate.", 400, "INVALID_TIME_RANGE");
        }
        const tenantTimezone = await (0, calendar_feed_helpers_1.resolveTenantTimezone)(prisma_1.prisma, tenantId);
        const uniqueAttendeeIds = Array.from(new Set(attendeeIds.map((id) => String(id || "").trim()).filter(Boolean)));
        const attendeeNameMap = new Map();
        const employeeToUserMap = new Map();
        const attendeeEmployeeIds = [];
        if (uniqueAttendeeIds.length > 0) {
            const [attendeeUsers, attendeeEmployees] = await Promise.all([
                typeof prisma_1.prisma.user?.findMany === "function"
                    ? prisma_1.prisma.user.findMany({
                        where: { id: { in: uniqueAttendeeIds }, profile: { tenantId } },
                        select: { id: true, email: true, profile: { select: { fullName: true } } },
                    })
                    : [],
                typeof prisma_1.prisma.employee?.findMany === "function"
                    ? prisma_1.prisma.employee.findMany({
                        where: { tenantId, userId: { in: uniqueAttendeeIds }, status: { notIn: ["terminated", "inactive"] } },
                        select: { id: true, userId: true, firstName: true, lastName: true },
                    })
                    : [],
            ]);
            for (const u of attendeeUsers || []) {
                attendeeNameMap.set(u.id, u.profile?.fullName || u.email);
            }
            for (const emp of attendeeEmployees || []) {
                if (emp.userId) {
                    employeeToUserMap.set(emp.id, emp.userId);
                    attendeeEmployeeIds.push(emp.id);
                    if (!attendeeNameMap.has(emp.userId)) {
                        const full = `${emp.firstName || ""} ${emp.lastName || ""}`.trim();
                        if (full)
                            attendeeNameMap.set(emp.userId, full);
                    }
                }
            }
        }
        const seenConflictKeys = new Set();
        const pushAttendeeConflict = (attId, title, evStartIso, evEndIso) => {
            const key = `${attId}:${evStartIso}:${evEndIso}:${title}`;
            if (seenConflictKeys.has(key))
                return;
            seenConflictKeys.add(key);
            attendeeConflicts.push({
                attendeeId: attId,
                attendeeName: attendeeNameMap.get(attId) || "Colleague",
                conflictingEventTitle: title,
                startDate: evStartIso,
                endDate: evEndIso,
            });
        };
        // 1. CHECK ATTENDEE CONFLICTS (Direct CalendarEvents + Expanded Recurring Series + Meetings/MeetingAttendees)
        if (uniqueAttendeeIds.length > 0) {
            const overlappingEvents = await prisma_1.prisma.calendarEvent.findMany({
                where: {
                    tenantId,
                    status: { notIn: ["cancelled", "deleted"] },
                    id: effectiveExcludeId ? { not: effectiveExcludeId } : undefined,
                    startDate: { lt: endDate },
                    endDate: { gt: startDate },
                    OR: [
                        { userId: { in: uniqueAttendeeIds } },
                        {
                            shares: {
                                some: {
                                    recipientId: { in: uniqueAttendeeIds },
                                    rsvpStatus: { not: "declined" },
                                },
                            },
                        },
                    ],
                },
                include: {
                    user: {
                        select: { id: true, email: true, profile: { select: { fullName: true } } },
                    },
                    shares: {
                        where: { recipientId: { in: uniqueAttendeeIds } },
                    },
                },
            });
            const directIds = new Set();
            for (const ev of overlappingEvents) {
                directIds.add(ev.id);
                // Skip unexpanded recurring masters in direct pass so expanded occurrences enforce exceptions accurately
                if (ev.recurrenceRule && !ev.recurringSeriesId) {
                    continue;
                }
                const involvedAttendees = new Set();
                if (uniqueAttendeeIds.includes(ev.userId)) {
                    involvedAttendees.add(ev.userId);
                }
                for (const s of ev.shares || []) {
                    if (uniqueAttendeeIds.includes(s.recipientId) && s.rsvpStatus !== "declined") {
                        involvedAttendees.add(s.recipientId);
                    }
                }
                const canSeeTitle = ev.userId === callerUserId || ev.visibility === "organization";
                const sanitizedTitle = canSeeTitle ? ev.title : "Busy (Scheduled Commitment)";
                for (const attId of involvedAttendees) {
                    pushAttendeeConflict(attId, sanitizedTitle, new Date(ev.startDate).toISOString(), new Date(ev.endDate).toISOString());
                }
            }
            // Check prior/overlapping recurring master series for attendee conflicts
            const attendeeRecurringMasters = await prisma_1.prisma.calendarEvent.findMany({
                where: {
                    tenantId,
                    recurringSeriesId: null,
                    recurrenceRule: { not: null },
                    status: { notIn: ["cancelled", "deleted"] },
                    id: effectiveExcludeId ? { not: effectiveExcludeId } : undefined,
                    startDate: { lt: endDate },
                    OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: startDate } }],
                    AND: [
                        {
                            OR: [
                                { userId: { in: uniqueAttendeeIds } },
                                {
                                    shares: {
                                        some: {
                                            recipientId: { in: uniqueAttendeeIds },
                                            rsvpStatus: { not: "declined" },
                                        },
                                    },
                                },
                            ],
                        },
                    ],
                },
                include: {
                    shares: { where: { recipientId: { in: uniqueAttendeeIds } } },
                },
                take: 150,
            });
            if (attendeeRecurringMasters.length > 0) {
                const masterIds = attendeeRecurringMasters.map((m) => m.id);
                const masterExceptions = await prisma_1.prisma.calendarEvent.findMany({
                    where: { tenantId, recurringSeriesId: { in: masterIds } },
                    include: { shares: { where: { recipientId: { in: uniqueAttendeeIds } } } },
                });
                const excByMaster = new Map();
                for (const exc of masterExceptions || []) {
                    if (!exc.recurringSeriesId)
                        continue;
                    const bucket = excByMaster.get(exc.recurringSeriesId) || [];
                    bucket.push(exc);
                    excByMaster.set(exc.recurringSeriesId, bucket);
                }
                for (const master of attendeeRecurringMasters) {
                    const excs = excByMaster.get(master.id) || [];
                    const occurrences = calendar_recurrence_service_1.CalendarRecurrenceService.expandSeries({
                        ...master,
                        timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(master.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
                    }, startDate, endDate, excs);
                    const masterInvolved = new Set();
                    if (uniqueAttendeeIds.includes(master.userId))
                        masterInvolved.add(master.userId);
                    for (const s of master.shares || []) {
                        if (uniqueAttendeeIds.includes(s.recipientId) && s.rsvpStatus !== "declined") {
                            masterInvolved.add(s.recipientId);
                        }
                    }
                    const canSeeTitle = master.userId === callerUserId || master.visibility === "organization";
                    const sanitizedTitle = canSeeTitle ? master.title : "Busy (Scheduled Commitment)";
                    for (const occ of occurrences) {
                        if (occ.status === "cancelled" || occ.status === "deleted")
                            continue;
                        const oStart = new Date(occ.startDate).getTime();
                        const oEnd = new Date(occ.endDate).getTime();
                        if (oStart < endMs && oEnd > startMs) {
                            for (const attId of masterInvolved) {
                                pushAttendeeConflict(attId, sanitizedTitle, occ.startDate, occ.endDate);
                            }
                        }
                    }
                }
            }
            // Check Meeting & MeetingAttendee overlaps for requested attendees
            if (attendeeEmployeeIds.length > 0 && typeof prisma_1.prisma.meeting?.findMany === "function") {
                const overlappingMeetings = await prisma_1.prisma.meeting.findMany({
                    where: {
                        tenantId,
                        status: { not: "cancelled" },
                        startTime: { lt: endDate },
                        endTime: { gt: startDate },
                        OR: [
                            { organizerId: { in: attendeeEmployeeIds } },
                            {
                                attendees: {
                                    some: {
                                        employeeId: { in: attendeeEmployeeIds },
                                        rsvpStatus: { not: "declined" },
                                    },
                                },
                            },
                        ],
                    },
                    include: {
                        attendees: {
                            where: { employeeId: { in: attendeeEmployeeIds } },
                        },
                    },
                    take: 100,
                });
                for (const mtg of overlappingMeetings || []) {
                    const involvedUsers = new Set();
                    if (mtg.organizerId && employeeToUserMap.has(mtg.organizerId)) {
                        involvedUsers.add(employeeToUserMap.get(mtg.organizerId));
                    }
                    for (const ma of (mtg.attendees || [])) {
                        if (ma.rsvpStatus === "declined")
                            continue;
                        const mappedUser = employeeToUserMap.get(ma.employeeId);
                        if (mappedUser)
                            involvedUsers.add(mappedUser);
                    }
                    for (const attUserId of involvedUsers) {
                        pushAttendeeConflict(attUserId, mtg.title || "Busy (Meeting)", new Date(mtg.startTime).toISOString(), new Date(mtg.endTime).toISOString());
                    }
                }
            }
        }
        // 2. CHECK ROOM CONFLICTS (Direct CalendarEvents + Recurring Room Series + Meetings)
        if (roomId) {
            const room = await prisma_1.prisma.meetingRoom.findFirst({
                where: { id: roomId, tenantId, isActive: true },
                select: { id: true, name: true },
            });
            if (room) {
                const conflictingCalendarEvent = await prisma_1.prisma.calendarEvent.findFirst({
                    where: {
                        tenantId,
                        roomId,
                        status: { notIn: ["cancelled", "deleted"] },
                        recurrenceRule: null,
                        id: effectiveExcludeId ? { not: effectiveExcludeId } : undefined,
                        startDate: { lt: endDate },
                        endDate: { gt: startDate },
                    },
                    select: { id: true, title: true, startDate: true, endDate: true },
                });
                if (conflictingCalendarEvent) {
                    roomConflict = {
                        roomId: room.id,
                        roomName: room.name,
                        conflictingTitle: conflictingCalendarEvent.title,
                        startDate: conflictingCalendarEvent.startDate.toISOString(),
                        endDate: conflictingCalendarEvent.endDate.toISOString(),
                    };
                }
                else {
                    // Expand recurring master events occupying the room
                    const roomMasters = await prisma_1.prisma.calendarEvent.findMany({
                        where: {
                            tenantId,
                            roomId,
                            recurringSeriesId: null,
                            recurrenceRule: { not: null },
                            status: { notIn: ["cancelled", "deleted"] },
                            id: effectiveExcludeId ? { not: effectiveExcludeId } : undefined,
                            startDate: { lt: endDate },
                            OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: startDate } }],
                        },
                        take: 100,
                    });
                    if (roomMasters.length > 0) {
                        const roomExceptions = await prisma_1.prisma.calendarEvent.findMany({
                            where: { tenantId, recurringSeriesId: { in: roomMasters.map((m) => m.id) } },
                        });
                        for (const master of roomMasters) {
                            const excs = (roomExceptions || []).filter((e) => e.recurringSeriesId === master.id);
                            const occurrences = calendar_recurrence_service_1.CalendarRecurrenceService.expandSeries({
                                ...master,
                                timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(master.timezone, tenantTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
                            }, startDate, endDate, excs);
                            const hit = occurrences.find((occ) => {
                                if (occ.status === "cancelled" || occ.status === "deleted")
                                    return false;
                                return new Date(occ.startDate).getTime() < endMs && new Date(occ.endDate).getTime() > startMs;
                            });
                            if (hit) {
                                roomConflict = {
                                    roomId: room.id,
                                    roomName: room.name,
                                    conflictingTitle: hit.title,
                                    startDate: hit.startDate,
                                    endDate: hit.endDate,
                                };
                                break;
                            }
                        }
                    }
                    if (!roomConflict) {
                        const conflictingMeeting = await prisma_1.prisma.meeting.findFirst({
                            where: {
                                tenantId,
                                roomId,
                                status: { not: "cancelled" },
                                startTime: { lt: endDate },
                                endTime: { gt: startDate },
                            },
                            select: { id: true, title: true, startTime: true, endTime: true },
                        });
                        if (conflictingMeeting) {
                            roomConflict = {
                                roomId: room.id,
                                roomName: room.name,
                                conflictingTitle: conflictingMeeting.title,
                                startDate: conflictingMeeting.startTime.toISOString(),
                                endDate: conflictingMeeting.endTime.toISOString(),
                            };
                        }
                    }
                }
            }
        }
        const hasAnyConflict = attendeeConflicts.length > 0 || roomConflict !== null;
        return {
            hasConflict: hasAnyConflict,
            hasConflicts: hasAnyConflict,
            attendeeConflicts,
            roomConflict,
        };
    }
}
exports.CalendarConflictService = CalendarConflictService;
