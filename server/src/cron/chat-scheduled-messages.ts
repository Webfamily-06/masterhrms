import { rawPrisma, prisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";
import { ChatService } from "../services/chat.service";
import { ChatPreferencesService } from "../services/chat-preferences.service";

let isRunning = false;
let scheduledCronTimer: NodeJS.Timeout | null = null;

/**
 * Queries due scheduled chat messages (`deliveryStatus = "scheduled"` and `scheduledFor <= now`),
 * atomically claims each row via `updateMany`, verifies sender write access, and delivers in real time.
 */
export async function processDueScheduledMessages(): Promise<{
  checked: number;
  sent: number;
  failed: number;
}> {
  if (isRunning) {
    return { checked: 0, sent: 0, failed: 0 };
  }
  isRunning = true;

  let checked = 0;
  let sent = 0;
  let failed = 0;

  try {
    const db: any = rawPrisma || prisma;
    const now = new Date();

    const dueMessages = await db.chatMessage.findMany({
      where: {
        deliveryStatus: "scheduled",
        scheduledFor: { lte: now },
        isDeletedForEveryone: false,
      },
      orderBy: { scheduledFor: "asc" },
      take: 25,
    });

    checked = dueMessages.length;

    for (const msg of dueMessages) {
      try {
        const userRoles = await db.userRole
          .findMany({
            where: {
              userId: msg.senderId,
              OR: [{ tenantId: msg.tenantId }, { tenantId: null }],
            },
            select: { role: true },
          })
          .catch(() => []);
        const roles: string[] = Array.isArray(userRoles)
          ? userRoles.map((r: any) => String(r.role))
          : [];

        await runWithTenantContext(
          {
            tenantId: msg.tenantId,
            userId: msg.senderId,
            roles,
            status: "ACTIVE",
            tenancyStrategy: "SHARED_SCHEMA",
            db,
          },
          async () => {
            const authCheck = await ChatService.authorizeThread({
              threadId: msg.threadId,
              tenantId: msg.tenantId,
              userId: msg.senderId,
              roles,
              allowAdminModeration: false,
              requireWritePermission: true,
            });

            let isBlocked = false;
            if (
              authCheck.authorized &&
              authCheck.threadType === "direct" &&
              authCheck.participantUserIds?.length
            ) {
              const peerId = authCheck.participantUserIds.find((id) => id && id !== msg.senderId);
              if (peerId) {
                const blockCheck = await ChatPreferencesService.isBlockedBetween(
                  msg.tenantId,
                  msg.senderId,
                  peerId
                );
                if (blockCheck.blocked) {
                  isBlocked = true;
                }
              }
            }

            if (!authCheck.authorized || isBlocked) {
              const failedClaim = await db.chatMessage.updateMany({
                where: { id: msg.id, deliveryStatus: "scheduled" },
                data: { deliveryStatus: "failed" },
              });
              if (failedClaim.count > 0) {
                failed += 1;
              }
              return;
            }

            const sentAt = new Date();
            const { senderName, senderAvatar } = await ChatService.resolveSenderIdentity({
              tenantId: msg.tenantId,
              userId: msg.senderId,
              fallbackName: msg.senderName,
              fallbackAvatar: msg.senderAvatar,
            });

            // Atomic claim lock before emitting so overlapping ticks or concurrent workers cannot duplicate
            const claimed = await db.chatMessage.updateMany({
              where: { id: msg.id, deliveryStatus: "scheduled" },
              data: {
                deliveryStatus: "sent",
                createdAt: sentAt,
                senderName,
                senderAvatar,
              },
            });
            if (claimed.count === 0) {
              return;
            }

            const deliveredMsg =
              (await db.chatMessage.findUnique({ where: { id: msg.id } })) || {
                ...msg,
                deliveryStatus: "sent",
                createdAt: sentAt,
                senderName,
                senderAvatar,
              };

            const participantUserIds = authCheck.participantUserIds || [msg.senderId];
            const hasAttachments =
              Array.isArray(deliveredMsg.attachments) && deliveredMsg.attachments.length > 0;
            const hasVoice = Boolean(deliveredMsg.voiceNote);

            if (hasAttachments || hasVoice) {
              await ChatService.bindMessageMediaPermissions({
                tenantId: msg.tenantId,
                messageId: deliveredMsg.id,
                actorUserId: msg.senderId,
                attachments: hasAttachments ? (deliveredMsg.attachments as any[]) : null,
                voiceNote: deliveredMsg.voiceNote || null,
                participantUserIds,
                threadType: authCheck.threadType || "direct",
              }).catch(() => {});
            }

            const broadcastAt = Date.now();
            await ChatService.emitToAuthorizedThread({
              tenantId: msg.tenantId,
              threadId: deliveredMsg.threadId,
              event: "chat:message",
              payload: {
                threadId: deliveredMsg.threadId,
                message: ChatService.sanitizeMessageForViewer(deliveredMsg, undefined, msg.tenantId),
                broadcastAt,
              },
              participantUserIds,
              perUserPayloadTransform:
                hasAttachments || hasVoice || Boolean((deliveredMsg.poll as any)?.isAnonymous)
                  ? (viewerId) => ({
                      threadId: deliveredMsg.threadId,
                      message: ChatService.sanitizeMessageForViewer(
                        deliveredMsg,
                        viewerId,
                        msg.tenantId
                      ),
                      broadcastAt,
                    })
                  : undefined,
            });

            await ChatService.dispatchMessageNotifications({
              tenantId: msg.tenantId,
              threadId: deliveredMsg.threadId,
              threadType: authCheck.threadType || "direct",
              group: authCheck.group,
              senderId: msg.senderId,
              senderName,
              message: deliveredMsg,
              participantUserIds,
              mentions: Array.isArray(deliveredMsg.mentions)
                ? (deliveredMsg.mentions as string[])
                : [],
            }).catch(() => {});

            sent += 1;
          }
        );
      } catch (msgErr: any) {
        console.warn(
          `[ChatScheduledMessagesCron] Error processing scheduled message ${msg?.id}:`,
          msgErr?.message || msgErr
        );
      }
    }
  } catch (err: any) {
    console.warn("[ChatScheduledMessagesCron] Sweep error:", err?.message || err);
  } finally {
    isRunning = false;
  }

  return { checked, sent, failed };
}

/**
 * Starts the 30-second scheduled chat message dispatcher (skipped on serverless or test runs).
 */
export function startChatScheduledMessagesCron(intervalMs = 30_000): NodeJS.Timeout | null {
  if (
    process.env.VERCEL === "1" ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT ||
    process.env.NODE_ENV === "test"
  ) {
    return null;
  }

  if (scheduledCronTimer) {
    return scheduledCronTimer;
  }

  scheduledCronTimer = setInterval(() => {
    void processDueScheduledMessages().catch((err: any) => {
      console.warn("[ChatScheduledMessagesCron] Tick error:", err?.message || err);
    });
  }, intervalMs);

  if (scheduledCronTimer.unref) {
    scheduledCronTimer.unref();
  }

  console.log("💬 [ChatScheduledMessagesCron] Background scheduled message dispatcher started (30s interval).");
  return scheduledCronTimer;
}

/**
 * Stops the scheduled chat message dispatcher during graceful shutdown.
 */
export function stopChatScheduledMessagesCron(): void {
  if (scheduledCronTimer) {
    clearInterval(scheduledCronTimer);
    scheduledCronTimer = null;
  }
}
