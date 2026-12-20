import { prisma } from "../prisma";
import { CalendarRecurrenceService } from "./calendar-recurrence.service";
import { resolveTenantTimezone } from "../lib/calendar-feed-helpers";
import { DEFAULT_CALENDAR_TIMEZONE, resolveEffectiveTimezone } from "../lib/calendar-timezone";

export class CalendarConflictValidationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  constructor(message: string, statusCode = 400, code = "INVALID_DATE") {
    super(message);
    this.name = "CalendarConflictValidationError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ConflictCheckParams {
  tenantId: string;
  callerUserId: string;
  eventId?: string; // Exclude when editing
  excludeEventId?: string; // Alias for exclude when editing
  startDate: Date;
  endDate: Date;
  attendeeIds?: string[];
  roomId?: string;
  db?: any;
}

export interface AttendeeConflict {
  attendeeId: string;
  attendeeName: string;
  conflictingEventTitle: string;
  startDate: string;
  endDate: string;
}

export interface RoomConflict {
  roomId: string;
  roomName: string;
  conflictingTitle: string;
  startDate: string;
  endDate: string;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  hasConflicts: boolean;
  attendeeConflicts: AttendeeConflict[];
  roomConflict: RoomConflict | null;
}

export class CalendarConflictService {
  /**
   * Checks for overlapping events for requested attendees and rooms
   */
  public static async checkConflicts(params: ConflictCheckParams): Promise<ConflictCheckResult> {
    const { tenantId, callerUserId, eventId, excludeEventId, startDate, endDate, attendeeIds = [], roomId } = params;
    const effectiveExcludeId = eventId || excludeEventId;
    const db = params.db || prisma;

    const attendeeConflicts: AttendeeConflict[] = [];
    let roomConflict: RoomConflict | null = null;

    if (
      !(startDate instanceof Date) ||
      isNaN(startDate.getTime()) ||
      !(endDate instanceof Date) ||
      isNaN(endDate.getTime())
    ) {
      throw new CalendarConflictValidationError("Valid startDate and endDate are required.", 400, "INVALID_DATE");
    }

    const startMs = startDate.getTime();
    const endMs = endDate.getTime();
    if (endMs <= startMs) {
      throw new CalendarConflictValidationError("endDate must be later than startDate.", 400, "INVALID_TIME_RANGE");
    }

    const tenantTimezone = await resolveTenantTimezone(db, tenantId);
    const uniqueAttendeeIds = Array.from(
      new Set(attendeeIds.map((id) => String(id || "").trim()).filter(Boolean))
    );

    const attendeeNameMap = new Map<string, string>();
    const employeeToUserMap = new Map<string, string>();
    const attendeeEmployeeIds: string[] = [];

    if (uniqueAttendeeIds.length > 0) {
      const [attendeeUsers, attendeeEmployees] = await Promise.all([
        typeof db.user?.findMany === "function"
          ? db.user.findMany({
              where: { id: { in: uniqueAttendeeIds }, profile: { tenantId } },
              select: { id: true, email: true, profile: { select: { fullName: true } } },
            })
          : [],
        typeof db.employee?.findMany === "function"
          ? db.employee.findMany({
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
            if (full) attendeeNameMap.set(emp.userId, full);
          }
        }
      }
    }

    const seenConflictKeys = new Set<string>();
    const pushAttendeeConflict = (attId: string, title: string, evStartIso: string, evEndIso: string) => {
      const key = `${attId}:${evStartIso}:${evEndIso}:${title}`;
      if (seenConflictKeys.has(key)) return;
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
      const overlappingEvents = await db.calendarEvent.findMany({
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

      const directIds = new Set<string>();
      for (const ev of overlappingEvents) {
        directIds.add(ev.id);
        // Skip unexpanded recurring masters in direct pass so expanded occurrences enforce exceptions accurately
        if (ev.recurrenceRule && !ev.recurringSeriesId) {
          continue;
        }
        const involvedAttendees = new Set<string>();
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
      const attendeeRecurringMasters = await db.calendarEvent.findMany({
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
        const masterIds = attendeeRecurringMasters.map((m: any) => m.id);
        const masterExceptions = await db.calendarEvent.findMany({
          where: { tenantId, recurringSeriesId: { in: masterIds } },
          include: { shares: { where: { recipientId: { in: uniqueAttendeeIds } } } },
        });
        const excByMaster = new Map<string, any[]>();
        for (const exc of masterExceptions || []) {
          if (!exc.recurringSeriesId) continue;
          const bucket = excByMaster.get(exc.recurringSeriesId) || [];
          bucket.push(exc);
          excByMaster.set(exc.recurringSeriesId, bucket);
        }

        for (const master of attendeeRecurringMasters) {
          const excs = excByMaster.get(master.id) || [];
          const occurrences = CalendarRecurrenceService.expandSeries(
            {
              ...master,
              timezone: resolveEffectiveTimezone(master.timezone, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE),
            },
            startDate,
            endDate,
            excs
          );
          const masterInvolved = new Set<string>();
          if (uniqueAttendeeIds.includes(master.userId)) masterInvolved.add(master.userId);
          for (const s of master.shares || []) {
            if (uniqueAttendeeIds.includes(s.recipientId) && s.rsvpStatus !== "declined") {
              masterInvolved.add(s.recipientId);
            }
          }
          const canSeeTitle = master.userId === callerUserId || master.visibility === "organization";
          const sanitizedTitle = canSeeTitle ? master.title : "Busy (Scheduled Commitment)";
          for (const occ of occurrences) {
            if (occ.status === "cancelled" || occ.status === "deleted") continue;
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
      if (attendeeEmployeeIds.length > 0 && typeof db.meeting?.findMany === "function") {
        const overlappingMeetings = await db.meeting.findMany({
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
          const involvedUsers = new Set<string>();
          if (mtg.organizerId && employeeToUserMap.has(mtg.organizerId)) {
            involvedUsers.add(employeeToUserMap.get(mtg.organizerId)!);
          }
          for (const ma of ((mtg as any).attendees || [])) {
            if (ma.rsvpStatus === "declined") continue;
            const mappedUser = employeeToUserMap.get(ma.employeeId);
            if (mappedUser) involvedUsers.add(mappedUser);
          }
          for (const attUserId of involvedUsers) {
            pushAttendeeConflict(
              attUserId,
              mtg.title || "Busy (Meeting)",
              new Date(mtg.startTime).toISOString(),
              new Date(mtg.endTime).toISOString()
            );
          }
        }
      }
    }

    // 2. CHECK ROOM CONFLICTS (Direct CalendarEvents + Recurring Room Series + Meetings)
    if (roomId) {
      const room = await db.meetingRoom.findFirst({
        where: { id: roomId, tenantId, isActive: true },
        select: { id: true, name: true },
      });

      if (room) {
        const conflictingCalendarEvent = await db.calendarEvent.findFirst({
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
        } else {
          // Expand recurring master events occupying the room
          const roomMasters = await db.calendarEvent.findMany({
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
            const roomExceptions = await db.calendarEvent.findMany({
              where: { tenantId, recurringSeriesId: { in: roomMasters.map((m: any) => m.id) } },
            });
            for (const master of roomMasters) {
              const excs = (roomExceptions || []).filter((e: any) => e.recurringSeriesId === master.id);
              const occurrences = CalendarRecurrenceService.expandSeries(
                {
                  ...master,
                  timezone: resolveEffectiveTimezone(master.timezone, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE),
                },
                startDate,
                endDate,
                excs
              );
              const hit = occurrences.find((occ) => {
                if (occ.status === "cancelled" || occ.status === "deleted") return false;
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
            const conflictingMeeting = await db.meeting.findFirst({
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
