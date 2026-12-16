import { rawPrisma, prisma } from "../../prisma";
import { MailOAuthService, resolveMailOAuthPayloadForAccount } from "./mail-oauth.service";
import { UserMailClientService, type OutboundEmailAttachment } from "./user-mail-client.service";
import { MailCacheService } from "./mail-cache.service";
import { MailRulesService } from "./mail-rules-and-search.service";

const activeAccountSyncLocks = new Set<string>();

export class MailBackgroundWorker {
  private static timer: NodeJS.Timeout | null = null;
  private static isSweeping = false;
  private static lastSyncSweepMs = 0;

  /**
   * Dispatches pending Undo-Grace and Scheduled-Send emails once `scheduledFor <= NOW()`.
   */
  static async processDueScheduledSends(): Promise<{ sent: number; failed: number }> {
    const db = rawPrisma || prisma;
    const schedDelegate = (db as any)?.userEmailScheduledSend;
    if (!schedDelegate || typeof schedDelegate.findMany !== "function") {
      return { sent: 0, failed: 0 };
    }

    let sent = 0;
    let failed = 0;

    const dueJobs: any[] = await schedDelegate
      .findMany({
        where: {
          status: "PENDING",
          scheduledFor: { lte: new Date() },
        },
        orderBy: { scheduledFor: "asc" },
        take: 20,
      })
      .catch(() => []);

    for (const job of dueJobs) {
      // Optimistic claim so duplicate sweeps don't double-send
      const claimed = await schedDelegate
        .updateMany({
          where: { id: job.id, status: "PENDING" },
          data: { status: "PROCESSING" },
        })
        .catch(() => ({ count: 0 }));
      if (!claimed || claimed.count === 0) continue;

      try {
        const acc = await db.userEmailAccount.findFirst({
          where: { id: job.accountId, userId: job.userId, tenantId: job.tenantId },
        });
        if (!acc || acc.status === "DISCONNECTED") {
          throw new Error("Sender mailbox account is unavailable or disconnected.");
        }

        const p = (job.payloadJson || {}) as any;
        const attachments: OutboundEmailAttachment[] = Array.isArray(p.attachmentsBase64)
          ? p.attachmentsBase64.map((a: any) => ({
              filename: String(a.filename || "attachment"),
              contentType: String(a.contentType || "application/octet-stream"),
              content: Buffer.from(String(a.contentBase64 || ""), "base64"),
            }))
          : [];

        const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
          acc,
          acc.smtpPassCipher,
          acc.smtpPassIv,
          acc.smtpPassAuthTag
        );

        const sendPayload = {
          to: p.to,
          cc: p.cc,
          bcc: p.bcc,
          subject: p.subject || "(No Subject)",
          body: p.body || "",
          html: p.html,
          inReplyTo: p.inReplyTo,
          attachments,
        };

        const result = oauth
          ? await MailOAuthService.sendOAuthMail(acc, oauth, sendPayload)
          : await UserMailClientService.sendSmtp(
              {
                host: acc.smtpHost,
                port: acc.smtpPort,
                security: acc.smtpSecurity as any,
                user: acc.smtpUser || acc.username || acc.email,
                pass: password,
                fromName: acc.fromName || acc.displayName || acc.email,
                fromEmail: acc.email,
              },
              sendPayload
            );

        if (result.success) {
          await schedDelegate.update({
            where: { id: job.id },
            data: { status: "SENT", sentMessageId: String(result.messageId || "sent"), error: null },
          });
          sent += 1;
        } else {
          await schedDelegate.update({
            where: { id: job.id },
            data: { status: "FAILED", error: result.error || "Dispatch failed" },
          });
          failed += 1;
        }
      } catch (err: any) {
        await schedDelegate
          .update({
            where: { id: job.id },
            data: { status: "FAILED", error: err?.message || "Unexpected dispatch failure" },
          })
          .catch(() => {});
        failed += 1;
      }
    }

    return { sent, failed };
  }

  /**
   * Restores snoozed emails whose `snoozedUntil <= NOW()` back to their original folder.
   */
  static async wakeExpiredSnoozes(): Promise<number> {
    const msgDelegate = ((rawPrisma || prisma) as any)?.userEmailMessage;
    if (!msgDelegate || typeof msgDelegate.findMany !== "function") return 0;

    const due: any[] = await msgDelegate
      .findMany({
        where: {
          folderKey: "Snoozed",
          isDeleted: false,
          snoozedUntil: { lte: new Date() },
        },
        take: 100,
      })
      .catch(() => []);

    let restored = 0;
    for (const msg of due) {
      await msgDelegate
        .update({
          where: { id: msg.id },
          data: {
            folderKey: msg.preSnoozeFolderKey || "INBOX",
            snoozedUntil: null,
            preSnoozeFolderKey: null,
            isRead: false,
          },
        })
        .catch(() => {});
      restored += 1;
    }
    return restored;
  }

  /**
   * Periodically syncs healthy mailboxes respecting per-account `syncIntervalMinutes` and concurrency locks.
   */
  static async syncDueMailboxes(limitAccounts = 5): Promise<{ syncedAccounts: number; errors: number }> {
    const db = rawPrisma || prisma;
    const accounts: any[] = await db.userEmailAccount
      .findMany({
        where: {
          status: "CONNECTED",
        },
        orderBy: [{ lastSyncedAt: "asc" }],
        take: limitAccounts * 2,
      })
      .catch(() => []);

    const now = Date.now();
    let syncedAccounts = 0;
    let errors = 0;

    for (const acc of accounts) {
      if (syncedAccounts >= limitAccounts) break;
      const r = await this.syncSingleAccount(acc);
      if (r.skipped) continue;
      if (r.success) syncedAccounts += 1;
      else errors += 1;
    }

    return { syncedAccounts, errors };
  }

  static async syncSingleAccount(acc: any): Promise<{ success: boolean; skipped?: boolean; total?: number; error?: string }> {
    if (!acc?.id) return { success: false, error: "Invalid account" };
    if (activeAccountSyncLocks.has(acc.id)) return { success: true, skipped: true };

    const intervalMs = Math.max(1, Number(acc.syncIntervalMinutes || 5)) * 60 * 1000;
    const lastMs = acc.lastSyncedAt ? new Date(acc.lastSyncedAt).getTime() : 0;
    if (Date.now() - lastMs < intervalMs && !acc._forceManualSync) {
      return { success: true, skipped: true };
    }

    activeAccountSyncLocks.add(acc.id);
    try {
      const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
        acc,
        acc.incomingPassCipher,
        acc.incomingPassIv,
        acc.incomingPassAuthTag
      );

      const syncRes = oauth
        ? await MailOAuthService.fetchMessagesOAuth(acc, oauth, {
            folder: "INBOX",
            page: 1,
            limit: 25,
            syncMode: "incremental",
          })
        : await UserMailClientService.fetchMessages(
            {
              protocol: acc.incomingProtocol as any,
              host: acc.incomingHost,
              port: acc.incomingPort,
              security: acc.incomingSecurity as any,
              user: acc.username || acc.email,
              pass: password,
            },
            { folder: "INBOX", page: 1, limit: 25 }
          );

      if (syncRes.success) {
        if (!oauth) {
          await MailCacheService.upsertFolderMessages({
            acc,
            folderKey: "INBOX",
            remoteTotal: syncRes.total,
            items: syncRes.messages || [],
          });
        }
        await MailRulesService.evaluateForAccountMessages({
          accountId: acc.id,
          tenantId: acc.tenantId,
          userId: acc.userId,
        }).catch(() => {});
        return { success: true, total: syncRes.total };
      }
      return { success: false, error: syncRes.error || "Sync failed" };
    } catch (err: any) {
      return { success: false, error: err?.message || "Sync failed" };
    } finally {
      activeAccountSyncLocks.delete(acc.id);
    }
  }

  static isAccountSyncLocked(accountId: string): boolean {
    return activeAccountSyncLocks.has(accountId);
  }

  static startWorker(intervalMs = 3000): void {
    if (this.timer) return;
    this.timer = setInterval(async () => {
      if (this.isSweeping) return;
      this.isSweeping = true;
      try {
        await this.processDueScheduledSends();
        await this.wakeExpiredSnoozes();
        const now = Date.now();
        if (now - this.lastSyncSweepMs >= 60_000) {
          this.lastSyncSweepMs = now;
          await this.syncDueMailboxes(5);
        }
      } catch (err: any) {
        console.warn("[MailBackgroundWorker] Sweep error:", err?.message);
      } finally {
        this.isSweeping = false;
      }
    }, intervalMs);

    if (this.timer.unref) {
      this.timer.unref();
    }
  }

  static stopWorker(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
