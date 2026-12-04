import { prisma, rawPrisma } from "../../prisma";
import { broadcastToTenant } from "../../socket";

const db = (rawPrisma || prisma) as any;

export interface LinkedCalendarParams {
  tenantId: string;
  userId?: string | null;
  sourceModule: string;
  sourceId: string;
  sourceUrl?: string | null;
  title: string;
  description?: string | null;
  dueDate?: Date | string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  allDay?: boolean;
  category?: string;
  participantUserIds?: string[];
}

export class CalendarSyncService {
  /**
   * Resolves a fallback organizer userId within the tenant when the caller or entity has none.
   */
  private static async resolveOrganizerUserId(tenantId: string, preferredUserId?: string | null): Promise<string | null> {
    if (preferredUserId && preferredUserId !== "system") return String(preferredUserId);
    const prof = await db.profile.findFirst({
      where: { tenantId },
      select: { userId: true },
    });
    return prof?.userId || null;
  }

  /**
   * Idempotently creates or updates a linked CalendarEvent for a module record
   * (Project deadline, Task due date, Milestone, CRM Deal closeDate, Helpdesk SLA, Leave dates).
   * If no dueDate/startDate is supplied, deletes any stale linked CalendarEvent cleanly.
   */
  public static async upsertLinkedCalendarEvent(params: LinkedCalendarParams): Promise<any | null> {
    const { tenantId, sourceModule, sourceId, sourceUrl, title, description } = params;
    if (!tenantId || !sourceModule || !sourceId) return null;

    const effectiveEndRaw = params.endDate || params.dueDate || params.startDate;
    if (!effectiveEndRaw) {
      await this.deleteLinkedCalendarEvent({ tenantId, sourceModule, sourceId });
      return null;
    }

    const endDt = new Date(effectiveEndRaw);
    if (isNaN(endDt.getTime())) return null;

    const startDt = params.startDate ? new Date(params.startDate) : new Date(endDt);
    if (isNaN(startDt.getTime())) return null;

    // Normalize all-day deadlines so startDate <= endDate cleanly
    const finalStart = startDt <= endDt ? startDt : endDt;
    const finalEnd = endDt >= finalStart ? endDt : finalStart;

    const organizerUserId = await this.resolveOrganizerUserId(tenantId, params.userId);
    if (!organizerUserId) return null;

    const existing = await db.calendarEvent.findFirst({
      where: { tenantId, sourceModule, sourceId },
    });

    let event: any;
    if (existing) {
      event = await db.calendarEvent.update({
        where: { id: existing.id },
        data: {
          title: String(title || existing.title).slice(0, 250),
          description: description !== undefined ? description : existing.description,
          startDate: finalStart,
          endDate: finalEnd,
          allDay: params.allDay !== undefined ? Boolean(params.allDay) : true,
          category: params.category || sourceModule,
          sourceUrl: sourceUrl || existing.sourceUrl,
          visibility: "team",
          status: "confirmed",
        },
      });
    } else {
      event = await db.calendarEvent.create({
        data: {
          tenantId,
          userId: organizerUserId,
          title: String(title).slice(0, 250),
          description: description || null,
          startDate: finalStart,
          endDate: finalEnd,
          allDay: params.allDay !== undefined ? Boolean(params.allDay) : true,
          category: params.category || sourceModule,
          sourceModule,
          sourceId,
          sourceUrl: sourceUrl || null,
          visibility: "team",
          status: "confirmed",
        },
      });

      // Add a 60-minute reminder trigger by default for upcoming deadlines
      const remindAt = new Date(finalEnd.getTime() - 60 * 60 * 1000);
      if (remindAt.getTime() > Date.now()) {
        await db.calendarEventReminder
          .create({
            data: {
              tenantId,
              eventId: event.id,
              userId: organizerUserId,
              minutesBefore: 60,
              remindAt,
              status: "pending",
              channel: "in_app",
            },
          })
          .catch(() => {});
      }
    }

    // Sync CalendarEventShare entries for assignees/participants
    const participantIds = Array.from(
      new Set(
        (params.participantUserIds || [])
          .map((u) => String(u || "").trim())
          .filter((u) => u && u !== String(event.userId))
      )
    );

    if (participantIds.length > 0) {
      await db.calendarEventShare
        .createMany({
          data: participantIds.map((recipientId) => ({
            eventId: event.id,
            recipientId,
            permission: "view",
            rsvpStatus: "accepted",
          })),
          skipDuplicates: true,
        })
        .catch(() => {});
    }

    broadcastToTenant(tenantId, "calendar:synced", {
      eventId: event.id,
      sourceModule,
      sourceId,
    });

    return event;
  }

  /**
   * Removes any linked CalendarEvent when the source entity or deadline is cleared.
   */
  public static async deleteLinkedCalendarEvent(params: {
    tenantId: string;
    sourceModule: string;
    sourceId: string;
  }): Promise<void> {
    if (!params.tenantId || !params.sourceModule || !params.sourceId) return;
    await db.calendarEvent
      .deleteMany({
        where: {
          tenantId: params.tenantId,
          sourceModule: params.sourceModule,
          sourceId: params.sourceId,
        },
      })
      .catch(() => {});
  }
}
