"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.meetingService = exports.MeetingService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const outbox_service_1 = require("./outbox.service");
const audit_service_1 = require("./audit.service");
class MeetingService {
    /**
     * 1. DASHBOARD OVERVIEW
     */
    static async getOverview(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const [upcomingMeetings, totalRooms, totalActionItems, openActionItems] = await Promise.all([
            db.meeting.count({ where: { tenantId, startTime: { gte: now }, status: "scheduled" } }),
            db.meetingRoom.count({ where: { tenantId, isActive: true } }),
            db.meetingActionItem.count({ where: { tenantId } }),
            db.meetingActionItem.count({
                where: { tenantId, status: { in: ["not_started", "in_progress", "open"] } },
            }),
        ]);
        return {
            upcomingMeetings,
            totalRooms,
            totalActionItems,
            openActionItems,
        };
    }
    /**
     * 2. MEETING ROOMS
     */
    static async listRooms(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingRoom.findMany({
            where: { tenantId },
            orderBy: { name: "asc" },
        });
    }
    static async createRoom(tenantId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingRoom.create({
            data: {
                tenantId,
                name: data.name,
                location: data.location || null,
                capacity: data.capacity ?? 10,
                amenities: data.amenities || "Video Conferencing, Display Monitor, Whiteboard",
                isActive: true,
            },
        });
    }
    /**
     * 3. MEETING TYPES
     */
    static async listTypes(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingTypeMaster.findMany({
            where: { tenantId },
            orderBy: { name: "asc" },
        });
    }
    static async createType(tenantId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingTypeMaster.create({
            data: {
                tenantId,
                name: data.name,
                color: data.color || "#6366f1",
                description: data.description || null,
                isActive: true,
            },
        });
    }
    /**
     * 4. MEETINGS & CONFLICT DETECTION
     */
    static async listMeetings(tenantId, filters) {
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (filters?.roomId)
            where.roomId = filters.roomId;
        if (filters?.typeId)
            where.typeId = filters.typeId;
        if (filters?.status)
            where.status = filters.status;
        if (filters?.startDate || filters?.endDate) {
            where.startTime = {};
            if (filters?.startDate)
                where.startTime.gte = new Date(filters.startDate);
            if (filters?.endDate)
                where.startTime.lte = new Date(filters.endDate);
        }
        return await db.meeting.findMany({
            where,
            include: {
                room: true,
                type: true,
                organizer: {
                    select: { id: true, firstName: true, lastName: true, employeeCode: true, email: true },
                },
                attendees: {
                    include: {
                        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, email: true } },
                    },
                },
                actionItems: true,
            },
            orderBy: { startTime: "asc" },
        });
    }
    static async createMeeting(tenantId, organizerId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        const start = new Date(data.startTime);
        const end = new Date(data.endTime);
        if (end <= start) {
            throw new Error("Meeting end time must be after start time.");
        }
        // 1. Room conflict check
        if (data.roomId) {
            const roomConflict = await db.meeting.findFirst({
                where: {
                    tenantId,
                    roomId: data.roomId,
                    status: { not: "cancelled" },
                    startTime: { lt: end },
                    endTime: { gt: start },
                },
                include: { room: true },
            });
            if (roomConflict) {
                throw new Error(`Room conflict: '${roomConflict.room?.name || "Selected Room"}' is already booked between ${new Date(roomConflict.startTime).toLocaleTimeString()} and ${new Date(roomConflict.endTime).toLocaleTimeString()} for meeting '${roomConflict.title}'.`);
            }
        }
        // 2. Organizer conflict check
        const organizerConflict = await db.meeting.findFirst({
            where: {
                tenantId,
                organizerId,
                status: { not: "cancelled" },
                startTime: { lt: end },
                endTime: { gt: start },
            },
        });
        if (organizerConflict) {
            throw new Error(`Schedule conflict: Organizer is already scheduled for meeting '${organizerConflict.title}' at this time.`);
        }
        const meeting = await db.meeting.create({
            data: {
                tenantId,
                title: data.title,
                typeId: data.typeId || null,
                roomId: data.roomId || null,
                organizerId,
                startTime: start,
                endTime: end,
                location: data.location || null,
                meetingUrl: data.meetingUrl || null,
                agenda: data.agenda || null,
                status: "scheduled",
            },
        });
        // Add attendees
        if (data.attendeeIds && data.attendeeIds.length > 0) {
            for (const empId of data.attendeeIds) {
                if (empId !== organizerId) {
                    await db.meetingAttendee.create({
                        data: {
                            meetingId: meeting.id,
                            employeeId: empId,
                            rsvpStatus: "pending",
                        },
                    });
                }
            }
        }
        await audit_service_1.AuditService.record({
            tenantId,
            actorId: organizerId,
            action: "meeting.created",
            entityType: "Meeting",
            entityId: meeting.id,
            newValues: { title: meeting.title, startTime: meeting.startTime },
        });
        await outbox_service_1.OutboxService.publish({
            tenantId,
            eventType: "meeting.created",
            entityType: "Meeting",
            entityId: meeting.id,
            payload: { title: meeting.title, startTime: meeting.startTime, attendeeCount: data.attendeeIds?.length || 0 },
        });
        return meeting;
    }
    static async updateMeetingStatus(tenantId, meetingId, status) {
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.meeting.findFirst({
            where: { id: meetingId, tenantId },
            select: { id: true },
        });
        if (!existing) {
            throw new Error("Meeting not found.");
        }
        return await db.meeting.update({
            where: { id: existing.id },
            data: { status },
        });
    }
    static async respondRsvp(tenantId, meetingId, employeeId, rsvpStatus, notes) {
        const allowedRsvpStatuses = new Set(["pending", "accepted", "declined", "tentative"]);
        const normalizedStatus = String(rsvpStatus || "").toLowerCase().trim();
        if (!allowedRsvpStatuses.has(normalizedStatus)) {
            throw new Error("Invalid RSVP status. Expected pending, accepted, declined, or tentative.");
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const meeting = await db.meeting.findFirst({
            where: { id: meetingId, tenantId },
            select: {
                id: true,
                status: true,
                organizerId: true,
                attendees: {
                    where: { employeeId },
                    select: { id: true },
                },
            },
        });
        if (!meeting) {
            throw new Error("Meeting not found.");
        }
        if (String(meeting.status || "").toLowerCase() === "cancelled") {
            throw new Error("Cannot update RSVP for a cancelled meeting.");
        }
        if (!meeting.attendees || meeting.attendees.length === 0) {
            throw new Error("Access denied: you are not invited to this meeting.");
        }
        return await db.meetingAttendee.upsert({
            where: {
                meetingId_employeeId: {
                    meetingId: meeting.id,
                    employeeId,
                },
            },
            create: {
                meetingId: meeting.id,
                employeeId,
                rsvpStatus: normalizedStatus,
                respondedAt: new Date(),
                notes,
            },
            update: {
                rsvpStatus: normalizedStatus,
                respondedAt: new Date(),
                notes,
            },
        });
    }
    /**
     * 5. MEETING ACTION ITEMS
     */
    static async listActionItems(tenantId, meetingId, status) {
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (meetingId)
            where.meetingId = meetingId;
        if (status)
            where.status = status;
        return await db.meetingActionItem.findMany({
            where,
            include: {
                meeting: { select: { id: true, title: true } },
                assignee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, email: true } },
            },
            orderBy: { dueDate: "asc" },
        });
    }
    static async createActionItem(tenantId, creatorId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingActionItem.create({
            data: {
                tenantId,
                meetingId: data.meetingId || null,
                title: data.title,
                description: data.description || null,
                assigneeId: data.assigneeId,
                creatorId,
                dueDate: data.dueDate ? new Date(data.dueDate) : null,
                priority: data.priority || "medium",
                status: "open",
            },
        });
    }
    static async updateActionItemStatus(tenantId, itemId, status, actor) {
        const allowedStatuses = new Set(["not_started", "in_progress", "completed", "open"]);
        const normalizedStatus = String(status || "").toLowerCase().trim();
        if (!allowedStatuses.has(normalizedStatus)) {
            throw new Error("Invalid action item status.");
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.meetingActionItem.findFirst({
            where: { id: itemId, tenantId },
            select: { id: true, assigneeId: true, creatorId: true },
        });
        if (!existing) {
            throw new Error("Action item not found.");
        }
        if (actor?.employeeId &&
            !actor.isAdmin &&
            existing.assigneeId !== actor.employeeId &&
            existing.creatorId !== actor.employeeId) {
            throw new Error("Access denied: you can only update action items assigned to or created by you.");
        }
        return await db.meetingActionItem.update({
            where: { id: existing.id },
            data: {
                status: normalizedStatus,
                completedAt: normalizedStatus === "completed" ? new Date() : null,
            },
        });
    }
    static async getEmployeeMeetings(tenantId, employeeId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const hrMeetings = await db.meeting.findMany({
            where: {
                tenantId,
                OR: [
                    { organizerId: employeeId },
                    { attendees: { some: { employeeId } } },
                ],
            },
            include: {
                room: true,
                type: true,
                organizer: { select: { id: true, firstName: true, lastName: true } },
                attendees: {
                    where: { employeeId },
                    select: { rsvpStatus: true, respondedAt: true },
                },
            },
            orderBy: { startTime: "asc" },
        });
        const hrMeetingIds = new Set(hrMeetings.map((m) => m.id));
        const empRow = typeof db?.employee?.findFirst === "function"
            ? await db.employee.findFirst({ where: { id: employeeId, tenantId }, select: { userId: true } }).catch(() => null)
            : null;
        const userId = empRow?.userId || null;
        const { ConferencingSyncService } = await Promise.resolve().then(() => __importStar(require("./video-conferencing/conferencing-sync.service")));
        const vcMeetings = await ConferencingSyncService.listMeetings(tenantId).catch(() => []);
        const matchedVc = vcMeetings.filter((vc) => (!vc.hrMeetingId || !hrMeetingIds.has(vc.hrMeetingId)) &&
            (vc.internalEmployeeIds.includes(employeeId) ||
                (userId && (vc.createdByUserId === userId || vc.hostUserId === userId))));
        const mappedVc = matchedVc.map((vc) => ({
            id: vc.id,
            title: vc.title,
            description: vc.description,
            startTime: vc.startIso,
            endTime: vc.endIso,
            location: vc.mode === "in_person" ? "Workspace" : vc.providerId || "Online",
            meetingUrl: vc.joinUrl,
            providerId: vc.providerId,
            sourceModule: vc.sourceModule,
            status: vc.status,
            organizerId: vc.hostUserId || vc.createdByUserId,
            organizer: { id: vc.hostUserId || vc.createdByUserId, firstName: vc.hostName || "Host", lastName: "" },
            room: null,
            type: { id: vc.sourceModule, name: vc.sourceModule.replace(/_/g, " ") },
            attendees: [{ rsvpStatus: "accepted", respondedAt: null }],
            externalInvitationsCount: vc.externalInvitations.length,
        }));
        return [...hrMeetings, ...mappedVc].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    }
    static async getEmployeeActionItems(tenantId, employeeId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.meetingActionItem.findMany({
            where: { tenantId, assigneeId: employeeId },
            include: {
                meeting: { select: { id: true, title: true } },
            },
            orderBy: { dueDate: "asc" },
        });
    }
}
exports.MeetingService = MeetingService;
exports.meetingService = MeetingService;
