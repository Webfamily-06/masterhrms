import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockNotificationModel = vi.hoisted(() => ({
  updateMany: vi.fn(),
  deleteMany: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
}));

const mockGlobalRecipient = vi.hoisted(() => ({
  updateMany: vi.fn(),
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => ({ notification: mockNotificationModel }),
  getTenantContext: () => ({ db: { notification: mockNotificationModel } }),
}));

vi.mock("../prisma", () => ({
  prisma: { notification: mockNotificationModel, globalNotificationRecipient: mockGlobalRecipient },
  rawPrisma: { notification: mockNotificationModel, globalNotificationRecipient: mockGlobalRecipient },
}));

vi.mock("../socket", () => ({
  getIO: () => null,
}));

vi.mock("../services/pusher.service", () => ({
  PusherService: { triggerUserEvent: vi.fn().mockResolvedValue(undefined) },
}));

import { NotificationService } from "../services/notification.service";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("Notifications Clear, Remove & Unread Parity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotificationModel.updateMany.mockResolvedValue({ count: 1 });
    mockNotificationModel.deleteMany.mockResolvedValue({ count: 1 });
    mockGlobalRecipient.updateMany.mockResolvedValue({ count: 1 });
  });

  it("markAsUnread clears readAt to null scoped by tenantId and userId", async () => {
    await NotificationService.markAsUnread("tenant-a", "notif-1", "user-1");

    expect(mockNotificationModel.updateMany).toHaveBeenCalledWith({
      where: { id: "notif-1", tenantId: "tenant-a", userId: "user-1" },
      data: { readAt: null },
    });
    expect(mockGlobalRecipient.updateMany).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant-a",
        userId: "user-1",
        OR: [{ notificationId: "notif-1" }, { inAppNotificationId: "notif-1" }],
      },
      data: { readAt: null },
    });
  });

  it("deleteNotification deletes single notification and soft-deletes recipient row", async () => {
    await NotificationService.deleteNotification("tenant-a", "notif-2", "user-1");

    expect(mockNotificationModel.deleteMany).toHaveBeenCalledWith({
      where: { id: "notif-2", tenantId: "tenant-a", userId: "user-1" },
    });
    expect(mockGlobalRecipient.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: "tenant-a",
          userId: "user-1",
          OR: [{ notificationId: "notif-2" }, { inAppNotificationId: "notif-2" }],
        },
        data: expect.objectContaining({
          deletedAt: expect.any(Date),
          dismissedAt: expect.any(Date),
        }),
      })
    );
  });

  it("clearRead deletes only read notifications (readAt != null)", async () => {
    await NotificationService.clearRead("tenant-a", "user-1");

    expect(mockNotificationModel.deleteMany).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant-a",
        userId: "user-1",
        readAt: { not: null },
      },
    });
  });

  it("clearAll deletes all notifications for user and marks recipient popups deleted", async () => {
    await NotificationService.clearAll("tenant-a", "user-1");

    expect(mockNotificationModel.deleteMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-a", userId: "user-1" },
    });
    expect(mockGlobalRecipient.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: "tenant-a", userId: "user-1", deletedAt: null },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      })
    );
  });

  it("registers /clear-read and /clear-all before /:id in both notification routers", () => {
    const pfSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/routes/platform-foundation.routes.ts"),
      "utf8"
    );
    const gnSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/routes/global-notifications.routes.ts"),
      "utf8"
    );

    const pfClearReadIdx = pfSrc.indexOf('"/shared/notifications/clear-read"');
    const pfClearAllIdx = pfSrc.indexOf('"/shared/notifications/clear-all"');
    const pfDeleteIdIdx = pfSrc.indexOf('"/shared/notifications/:id"');
    expect(pfClearReadIdx).toBeGreaterThan(-1);
    expect(pfClearAllIdx).toBeGreaterThan(-1);
    expect(pfDeleteIdIdx).toBeGreaterThan(pfClearAllIdx);
    expect(pfDeleteIdIdx).toBeGreaterThan(pfClearReadIdx);

    const gnClearReadIdx = gnSrc.indexOf('"/clear-read"');
    const gnClearAllIdx = gnSrc.indexOf('"/clear-all"');
    const gnGetIdIdx = gnSrc.indexOf('platformGlobalNotificationsRouter.get("/:id"');
    expect(gnClearReadIdx).toBeGreaterThan(-1);
    expect(gnClearAllIdx).toBeGreaterThan(-1);
    expect(gnGetIdIdx).toBeGreaterThan(gnClearAllIdx);
    expect(gnGetIdIdx).toBeGreaterThan(gnClearReadIdx);
  });
});

describe("Cross-Platform Web <-> Mobile WebRTC Parity", () => {
  it("uses identical polite-peer ordering (localId > remoteId) across Web 1:1, Web Mesh, and Mobile", () => {
    const webChatSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/components/chat/unified-chat-app.tsx"),
      "utf8"
    );
    const webMeshSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/components/chat/multi-participant-meeting-dialog.tsx"),
      "utf8"
    );
    const mobileRtcSrc = fs.readFileSync(
      path.join(REPO_ROOT, "mobile-app/services/webrtc-engine.ts"),
      "utf8"
    );

    expect(webChatSrc).toContain("const isPolite = String(currentUserId) > String(senderId);");
    expect(webMeshSrc).toContain("const isPolite = String(currentUserId) > String(senderId);");
    expect(mobileRtcSrc).toContain("const isPolite = myId > peerUserId;");
    expect(webChatSrc).not.toContain("const isPolite = currentUserId < senderId;");
  });

  it("ensures Web group mesh polls /signals, Web 1:1 upgrades audio->video on remote screen share, and Mobile tags signals with _sid", () => {
    const webChatSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/components/chat/unified-chat-app.tsx"),
      "utf8"
    );
    const webMeshSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/components/chat/multi-participant-meeting-dialog.tsx"),
      "utf8"
    );
    const mobileRtcSrc = fs.readFileSync(
      path.join(REPO_ROOT, "mobile-app/services/webrtc-engine.ts"),
      "utf8"
    );

    expect(mobileRtcSrc).toContain("_sid: `mob_");
    expect(webMeshSrc).toContain("/signals${qs}");
    expect(webChatSrc).toContain('setActiveCallType((prev) => (prev === "audio" ? "video" : prev))');
    expect(webChatSrc).toContain('emitWebRtcSignal(targetCall.fromUserId, targetCall.callId, { type: "callee-ready" })');
  });
});
