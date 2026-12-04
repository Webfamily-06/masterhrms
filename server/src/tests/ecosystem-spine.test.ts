import { describe, it, expect, vi, beforeEach } from "vitest";

const mockChatGroupFindFirst = vi.fn();
const mockChatGroupCreate = vi.fn();
const mockChatGroupFindUnique = vi.fn();
const mockChatGroupMemberCreateMany = vi.fn();
const mockChatMessageCreate = vi.fn();
const mockProjectUpdateMany = vi.fn();

const mockCalendarEventFindFirst = vi.fn();
const mockCalendarEventCreate = vi.fn();
const mockCalendarEventUpdate = vi.fn();
const mockCalendarEventDeleteMany = vi.fn();
const mockCalendarEventReminderCreate = vi.fn();
const mockCalendarEventShareCreateMany = vi.fn();

const mockProfileFindFirst = vi.fn();
const mockProfileFindMany = vi.fn();
const mockUserFindMany = vi.fn();
const mockEmployeeFindMany = vi.fn();

const mockBroadcastToTenant = vi.fn();
const mockEmitToAuthorizedThread = vi.fn();
const mockCreateNotification = vi.fn();
const mockCheckTenantEntitlement = vi.fn();
const mockSendTodoEmail = vi.fn();
const mockResolveWhatsAppGatewayConfig = vi.fn();
const mockSendMetaWhatsAppTemplate = vi.fn();
const mockListWhatsAppTemplates = vi.fn();

vi.mock("../prisma", () => {
  const mockDb: any = {
    chatGroup: {
      findFirst: (...args: any[]) => mockChatGroupFindFirst(...args),
      create: (...args: any[]) => mockChatGroupCreate(...args),
      findUnique: (...args: any[]) => mockChatGroupFindUnique(...args),
    },
    chatGroupMember: {
      createMany: (...args: any[]) => mockChatGroupMemberCreateMany(...args),
    },
    chatMessage: {
      create: (...args: any[]) => mockChatMessageCreate(...args),
    },
    project: {
      updateMany: (...args: any[]) => mockProjectUpdateMany(...args),
    },
    calendarEvent: {
      findFirst: (...args: any[]) => mockCalendarEventFindFirst(...args),
      create: (...args: any[]) => mockCalendarEventCreate(...args),
      update: (...args: any[]) => mockCalendarEventUpdate(...args),
      deleteMany: (...args: any[]) => mockCalendarEventDeleteMany(...args),
    },
    calendarEventReminder: {
      create: (...args: any[]) => mockCalendarEventReminderCreate(...args),
    },
    calendarEventShare: {
      createMany: (...args: any[]) => mockCalendarEventShareCreateMany(...args),
    },
    profile: {
      findFirst: (...args: any[]) => mockProfileFindFirst(...args),
      findMany: (...args: any[]) => mockProfileFindMany(...args),
    },
    user: {
      findMany: (...args: any[]) => mockUserFindMany(...args),
    },
    employee: {
      findMany: (...args: any[]) => mockEmployeeFindMany(...args),
    },
  };
  mockDb.$transaction = async (fn: (tx: any) => Promise<any>) => fn(mockDb);
  return {
    prisma: mockDb,
    rawPrisma: mockDb,
  };
});

vi.mock("../socket", () => ({
  broadcastToTenant: (...args: any[]) => mockBroadcastToTenant(...args),
}));

vi.mock("../services/chat.service", () => ({
  ChatService: {
    emitToAuthorizedThread: (...args: any[]) => mockEmitToAuthorizedThread(...args),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: (...args: any[]) => mockCreateNotification(...args),
  },
}));

vi.mock("../middleware/entitlements", () => ({
  checkTenantEntitlement: (...args: any[]) => mockCheckTenantEntitlement(...args),
}));

vi.mock("../lib/email", () => ({
  sendTodoNotificationEmail: (...args: any[]) => mockSendTodoEmail(...args),
}));

vi.mock("../services/whatsapp-platform.service", () => ({
  resolveWhatsAppGatewayConfig: (...args: any[]) => mockResolveWhatsAppGatewayConfig(...args),
  sendMetaWhatsAppTemplate: (...args: any[]) => mockSendMetaWhatsAppTemplate(...args),
}));

vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: {
    listTemplates: (...args: any[]) => mockListWhatsAppTemplates(...args),
  },
}));

import { EntityChatBridgeService } from "../services/ecosystem/entity-chat-bridge.service";
import { CalendarSyncService } from "../services/ecosystem/calendar-sync.service";
import { EcosystemDispatchService } from "../services/ecosystem/ecosystem-dispatch.service";
import { getAuthoritativeTemplates } from "../lib/email-templates-registry";

describe("Organization Ecosystem Spine Services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProjectUpdateMany.mockResolvedValue({ count: 1 });
    mockChatGroupMemberCreateMany.mockResolvedValue({ count: 1 });
    mockChatMessageCreate.mockResolvedValue({ id: "msg-1" });
    mockEmitToAuthorizedThread.mockResolvedValue(undefined);
    mockCalendarEventReminderCreate.mockResolvedValue({ id: "rem-1" });
    mockCalendarEventShareCreateMany.mockResolvedValue({ count: 1 });
    mockCreateNotification.mockResolvedValue({ id: "notif-1" });
    mockSendTodoEmail.mockResolvedValue(true);
    mockSendMetaWhatsAppTemplate.mockResolvedValue({ success: true });
  });

  describe("EntityChatBridgeService", () => {
    it("creates a linked ChatGroup, adds members, links Project.chatGroupId, and emits thread event", async () => {
      mockChatGroupFindFirst.mockResolvedValue(null);
      mockChatGroupCreate.mockResolvedValue({
        id: "grp-100",
        tenantId: "tenant-1",
        name: "Alpha Launch",
        category: "project",
        sourceEntityId: "proj-1",
      });
      mockChatGroupFindUnique.mockResolvedValue({
        id: "grp-100",
        name: "Alpha Launch",
        category: "project",
        sourceEntityId: "proj-1",
        members: [{ userId: "user-1" }, { userId: "user-2" }],
      });

      const res = await EntityChatBridgeService.ensureEntityChatGroup({
        tenantId: "tenant-1",
        category: "project",
        sourceEntityId: "proj-1",
        name: "Alpha Launch",
        ownerUserId: "user-1",
        memberUserIds: ["user-1", "user-2"],
      });

      expect(res).not.toBeNull();
      expect(res?.created).toBe(true);
      expect(res?.threadId).toBe("group_grp-100");
      expect(mockChatGroupCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: "tenant-1",
            category: "project",
            sourceEntityId: "proj-1",
          }),
        })
      );
      expect(mockProjectUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "proj-1", tenantId: "tenant-1" },
          data: { chatGroupId: "grp-100" },
        })
      );
      expect(mockEmitToAuthorizedThread).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId: "group_grp-100",
          event: "chat:group_created",
        })
      );
    });

    it("is idempotent when group already exists and only backfills missing members", async () => {
      mockChatGroupFindFirst.mockResolvedValue({
        id: "grp-100",
        tenantId: "tenant-1",
        name: "Alpha Launch",
        members: [{ userId: "user-1" }],
      });
      mockChatGroupFindUnique.mockResolvedValue({
        id: "grp-100",
        name: "Alpha Launch",
        members: [{ userId: "user-1" }, { userId: "user-3" }],
      });

      const res = await EntityChatBridgeService.ensureEntityChatGroup({
        tenantId: "tenant-1",
        category: "project",
        sourceEntityId: "proj-1",
        name: "Alpha Launch",
        ownerUserId: "user-1",
        memberUserIds: ["user-1", "user-3"],
      });

      expect(res?.created).toBe(false);
      expect(mockChatGroupCreate).not.toHaveBeenCalled();
      expect(mockChatGroupMemberCreateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [{ tenantId: "tenant-1", groupId: "grp-100", userId: "user-3", role: "member" }],
        })
      );
    });
  });

  describe("CalendarSyncService", () => {
    it("creates a linked CalendarEvent with reminder & participant shares", async () => {
      mockCalendarEventFindFirst.mockResolvedValue(null);
      const futureDue = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
      mockCalendarEventCreate.mockResolvedValue({
        id: "cal-1",
        tenantId: "tenant-1",
        userId: "user-1",
        sourceModule: "project",
        sourceId: "proj-1",
      });

      const ev = await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: "tenant-1",
        userId: "user-1",
        sourceModule: "project",
        sourceId: "proj-1",
        sourceUrl: "/projects?project=proj-1",
        title: "Project Deadline: Alpha Launch",
        dueDate: futureDue,
        participantUserIds: ["user-1", "user-2"],
      });

      expect(ev?.id).toBe("cal-1");
      expect(mockCalendarEventCreate).toHaveBeenCalledTimes(1);
      expect(mockCalendarEventReminderCreate).toHaveBeenCalledTimes(1);
      expect(mockCalendarEventShareCreateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [{ eventId: "cal-1", recipientId: "user-2", permission: "view", rsvpStatus: "accepted" }],
        })
      );
      expect(mockBroadcastToTenant).toHaveBeenCalledWith(
        "tenant-1",
        "calendar:synced",
        expect.objectContaining({ sourceModule: "project", sourceId: "proj-1" })
      );
    });

    it("deletes stale CalendarEvent when cleared dueDate is passed", async () => {
      mockCalendarEventDeleteMany.mockResolvedValue({ count: 1 });

      const ev = await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: "tenant-1",
        userId: "user-1",
        sourceModule: "project",
        sourceId: "proj-1",
        title: "Cleared Deadline",
        dueDate: null,
      });

      expect(ev).toBeNull();
      expect(mockCalendarEventDeleteMany).toHaveBeenCalledWith({
        where: { tenantId: "tenant-1", sourceModule: "project", sourceId: "proj-1" },
      });
    });
  });

  describe("EcosystemDispatchService & Email Registry", () => {
    it("dispatches in-app notification + email and skips WhatsApp when addon is not entitled", async () => {
      mockUserFindMany.mockResolvedValue([{ id: "user-2", email: "dev@acme.com" }]);
      mockProfileFindMany.mockResolvedValue([{ userId: "user-2", fullName: "Dev User", phone: "15551234567" }]);
      mockEmployeeFindMany.mockResolvedValue([]);
      mockCheckTenantEntitlement.mockResolvedValue({ entitled: false });

      await EcosystemDispatchService.dispatch({
        tenantId: "tenant-1",
        userIds: ["user-2"],
        eventKey: "project.task_assigned",
        title: "New Task",
        message: "Complete API sync",
        module: "projects",
        actionUrl: "/projects?project=proj-1&tab=tasks",
        emailTemplateId: "project-task-assigned",
      });

      expect(mockCreateNotification).toHaveBeenCalledTimes(1);
      expect(mockSendTodoEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: "project-task-assigned",
          toEmail: "dev@acme.com",
          assigneeName: "Dev User",
        })
      );
      expect(mockSendMetaWhatsAppTemplate).not.toHaveBeenCalled();
    });

    it("sends Meta WhatsApp template when whatsapp-alerts add-on is entitled and connected", async () => {
      mockUserFindMany.mockResolvedValue([{ id: "user-2", email: "dev@acme.com" }]);
      mockProfileFindMany.mockResolvedValue([{ userId: "user-2", fullName: "Dev User", phone: "+15551234567" }]);
      mockEmployeeFindMany.mockResolvedValue([]);
      mockCheckTenantEntitlement.mockResolvedValue({ entitled: true });
      mockResolveWhatsAppGatewayConfig.mockResolvedValue({
        enabled: true,
        phoneNumberId: "pn-1",
        accessToken: "wa-tok",
      });
      mockListWhatsAppTemplates.mockResolvedValue([
        {
          id: "tpl-wa-1",
          eventKey: "project.task_assigned",
          autoSendEnabled: true,
          metaTemplateName: "task_assigned_alert",
          language: "en_US",
          variableMappings: [
            { index: 1, varKey: "assignee_name", sample: "User" },
            { index: 2, varKey: "task_title", sample: "Task" },
          ],
        },
      ]);

      await EcosystemDispatchService.dispatch({
        tenantId: "tenant-1",
        userIds: ["user-2"],
        eventKey: "project.task_assigned",
        title: "New Task",
        message: "Complete API sync",
        module: "projects",
        entityTitle: "Ship Ecosystem",
        enableEmail: false,
      });

      expect(mockSendMetaWhatsAppTemplate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "15551234567",
          templateName: "task_assigned_alert",
          bodyParams: ["Dev User", "Ship Ecosystem"],
        })
      );
    });

    it("registers cross-module ecosystem email templates in email-templates-registry", () => {
      const ids = getAuthoritativeTemplates().map((t) => t.id);
      expect(ids).toEqual(
        expect.arrayContaining([
          "project-task-assigned",
          "project-deadline-reminder",
          "project-milestone-completed",
          "crm-deal-won",
          "helpdesk-ticket-updated",
        ])
      );
    });
  });
});
