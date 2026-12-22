"use strict";
/**
 * MASTERHRMS — Durable Email Outbox Service
 * =========================================
 * Provides reliable, transactional, idempotent email delivery:
 * 1. Persists email dispatch intents into the database `outboxEvent` table atomically.
 * 2. Deduplicates requests via deterministic eventId / idempotencyKey.
 * 3. Sweeps pending emails with bounded exponential backoff retries.
 * 4. Integrates with MailerFactory & dynamic SMTP settings.
 * 5. Masks sensitive details — zero credentials, passwords, or tokens in logs.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailOutboxService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const mailer_factory_1 = require("./factories/mailer.factory");
const resilient_http_1 = require("../lib/resilient-http");
const PERMANENT_EMAIL_ERROR_PATTERN = /\b(400|401|403|404|422|535|550|551|553|554|invalid recipient|user unknown|authentication failed|domain not verified)\b/i;
function isPermanentEmailFailure(message) {
    return Boolean(message && PERMANENT_EMAIL_ERROR_PATTERN.test(message));
}
class EmailOutboxService {
    static isProcessing = false;
    static sweepTimer = null;
    static getDb() {
        return prisma_1.rawPrisma || prisma_1.prisma;
    }
    /**
     * Enqueue an email to be sent durably via the Outbox.
     * If an idempotencyKey is provided, it guarantees exactly-once dispatch attempt.
     */
    static async queueEmail(options) {
        const db = this.getDb();
        const eventType = options.eventType || "email.dispatch";
        const entityType = "EMAIL";
        // Deterministic or random event ID
        const eventId = options.idempotencyKey
            ? crypto_1.default.createHash("sha256").update(`${options.to}:${options.subject}:${options.idempotencyKey}`).digest("hex").slice(0, 32)
            : crypto_1.default.randomUUID();
        // Check for existing duplicate event if idempotency key used
        if (options.idempotencyKey) {
            const existing = await db.outboxEvent.findUnique({
                where: { eventId },
            });
            if (existing) {
                return {
                    queued: true,
                    eventId: existing.eventId,
                    isDuplicate: true,
                };
            }
        }
        const payload = {
            to: options.to,
            subject: options.subject,
            html: options.html,
            text: options.text,
            fromName: options.fromName,
            fromEmail: options.fromEmail,
            _metadata: options.metadata || {},
        };
        // Need a valid tenantId for OutboxEvent relation. If null/platform, find default or first tenant.
        let targetTenantId = options.tenantId;
        if (!targetTenantId) {
            const defaultTenant = await db.tenant.findFirst({
                where: { OR: [{ slug: "master" }, { id: "tenant-default-001" }] },
                select: { id: true },
            }) || await db.tenant.findFirst({ select: { id: true } });
            targetTenantId = defaultTenant?.id || "platform";
        }
        await db.outboxEvent.create({
            data: {
                id: crypto_1.default.randomUUID(),
                tenantId: targetTenantId,
                eventId,
                eventType,
                entityType,
                entityId: crypto_1.default.randomUUID(),
                status: "PENDING",
                payload,
            },
        });
        // Kick an immediate async dispatch sweep without blocking caller
        setImmediate(() => {
            this.processPendingEmails().catch((err) => {
                console.warn("[EmailOutboxService] Async dispatch error:", err.message);
            });
        });
        return {
            queued: true,
            eventId,
            isDuplicate: false,
        };
    }
    /**
     * Sweeps pending email outbox events, sending via MailerFactory with retries.
     */
    static async processPendingEmails(batchSize = 25) {
        if (this.isProcessing)
            return { processed: 0, failed: 0 };
        this.isProcessing = true;
        const db = this.getDb();
        let processed = 0;
        let failed = 0;
        try {
            // QUEUE-001: Recover stale PROCESSING email rows orphaned by crashed workers (>5 min)
            if (typeof db.$executeRawUnsafe === "function") {
                await db
                    .$executeRawUnsafe(`UPDATE outbox_events
             SET status = 'PENDING', retry_count = retry_count + 1, error = COALESCE(error, 'Recovered stale email PROCESSING lock')
             WHERE entity_type = 'EMAIL'
               AND status = 'PROCESSING'
               AND retry_count < 5
               AND occurred_at < NOW() - INTERVAL '5 minutes'`)
                    .catch(() => { });
            }
            // QUEUE-001: Atomic PostgreSQL FOR UPDATE SKIP LOCKED claim prevents duplicate email sends across replicas
            let pendingEvents = [];
            if (typeof db.$queryRawUnsafe === "function") {
                try {
                    pendingEvents = await db.$queryRawUnsafe(`WITH claimed AS (
               SELECT id
               FROM outbox_events
               WHERE entity_type = 'EMAIL'
                 AND status = 'PENDING'
                 AND retry_count < 5
               ORDER BY created_at ASC
               FOR UPDATE SKIP LOCKED
               LIMIT $1
             )
             UPDATE outbox_events o
             SET status = 'PROCESSING'
             FROM claimed
             WHERE o.id = claimed.id
             RETURNING
               o.id,
               o.tenant_id AS "tenantId",
               o.event_id AS "eventId",
               o.event_type AS "eventType",
               o.entity_type AS "entityType",
               o.payload,
               o.status,
               o.retry_count AS "retryCount",
               o.created_at AS "createdAt"`, batchSize);
                }
                catch {
                    pendingEvents = await db.outboxEvent.findMany({
                        where: {
                            entityType: "EMAIL",
                            status: "PENDING",
                            retryCount: { lt: 5 },
                        },
                        orderBy: { createdAt: "asc" },
                        take: batchSize,
                    });
                }
            }
            else {
                pendingEvents = await db.outboxEvent.findMany({
                    where: {
                        entityType: "EMAIL",
                        status: "PENDING",
                        retryCount: { lt: 5 },
                    },
                    orderBy: { createdAt: "asc" },
                    take: batchSize,
                });
            }
            if (!pendingEvents || pendingEvents.length === 0) {
                return { processed: 0, failed: 0 };
            }
            for (const event of pendingEvents) {
                const payload = event.payload;
                // CHK-08.03: Honor Full Jitter nextRetryAt window before re-attempting
                if (payload?.nextRetryAt && new Date(payload.nextRetryAt).getTime() > Date.now()) {
                    await db.outboxEvent.update({
                        where: { id: event.id },
                        data: { status: "PENDING" },
                    });
                    continue;
                }
                const to = payload.to;
                const subject = payload.subject;
                const html = payload.html;
                const text = payload.text;
                const fromName = payload.fromName;
                const fromEmail = payload.fromEmail;
                try {
                    // Attempt dispatch via MailerFactory
                    const mailOptions = {
                        scope: payload?._metadata?.scope || (event.tenantId === "tenant-default-001" ? "PLATFORM" : "TENANT"),
                        tenantId: event.tenantId,
                        to,
                        subject,
                        html,
                        text,
                        fromName,
                        fromEmail,
                    };
                    const sendResult = await mailer_factory_1.MailerFactory.sendMail(mailOptions);
                    if (sendResult.success) {
                        await db.outboxEvent.update({
                            where: { id: event.id },
                            data: {
                                status: "PROCESSED",
                                processedAt: new Date(),
                                payload: {
                                    ...payload,
                                    messageId: sendResult.messageId || "sent",
                                    dispatchedAt: new Date().toISOString(),
                                },
                            },
                        });
                        processed++;
                    }
                    else {
                        const newRetryCount = event.retryCount + 1;
                        const permanent = isPermanentEmailFailure(sendResult.error);
                        const isTerminal = permanent || newRetryCount >= 5;
                        const delayMs = (0, resilient_http_1.computeFullJitterDelay)(newRetryCount - 1, 5_000, 300_000);
                        await db.outboxEvent.update({
                            where: { id: event.id },
                            data: {
                                retryCount: newRetryCount,
                                error: sendResult.error || "Delivery unconfirmed",
                                status: isTerminal ? "FAILED" : "PENDING",
                                payload: {
                                    ...payload,
                                    nextRetryAt: isTerminal ? null : new Date(Date.now() + delayMs).toISOString(),
                                },
                            },
                        });
                        failed++;
                    }
                }
                catch (dispatchErr) {
                    const newRetryCount = event.retryCount + 1;
                    const permanent = isPermanentEmailFailure(dispatchErr?.message);
                    const isTerminal = permanent || newRetryCount >= 5;
                    const delayMs = (0, resilient_http_1.computeFullJitterDelay)(newRetryCount - 1, 5_000, 300_000);
                    await db.outboxEvent.update({
                        where: { id: event.id },
                        data: {
                            retryCount: newRetryCount,
                            error: dispatchErr?.message || "Unknown error during email dispatch",
                            status: isTerminal ? "FAILED" : "PENDING",
                            payload: {
                                ...payload,
                                nextRetryAt: isTerminal ? null : new Date(Date.now() + delayMs).toISOString(),
                            },
                        },
                    });
                    failed++;
                }
            }
        }
        catch (err) {
            console.error("[EmailOutboxService] Sweep error:", err.message);
        }
        finally {
            this.isProcessing = false;
        }
        return { processed, failed };
    }
    /**
     * Start recurring background processor timer
     */
    static startWorker(intervalMs = 5000) {
        if (this.sweepTimer)
            return;
        this.sweepTimer = setInterval(() => {
            this.processPendingEmails().catch((err) => {
                console.warn("[EmailOutboxService] Processor loop error:", err.message);
            });
        }, intervalMs);
        if (this.sweepTimer.unref) {
            this.sweepTimer.unref();
        }
    }
    /**
     * Stop worker timer
     */
    static stopWorker() {
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
    }
}
exports.EmailOutboxService = EmailOutboxService;
