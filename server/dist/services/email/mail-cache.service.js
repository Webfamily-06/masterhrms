"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailCacheService = void 0;
exports.normalizeCanonicalFolderKey = normalizeCanonicalFolderKey;
exports.normalizeThreadSubject = normalizeThreadSubject;
const prisma_1 = require("../../prisma");
const mail_rules_and_search_service_1 = require("./mail-rules-and-search.service");
function normalizeCanonicalFolderKey(folder) {
    const raw = String(folder || "INBOX").trim();
    const low = raw.toLowerCase();
    if (low === "inbox")
        return "INBOX";
    if (low === "sent" || low === "sent items" || low === "sentmessages" || low === "[gmail]/sent mail")
        return "Sent";
    if (low === "drafts" || low === "[gmail]/drafts")
        return "Drafts";
    if (low === "trash" || low === "deleted items" || low === "deleteditems" || low === "[gmail]/trash")
        return "Trash";
    if (low === "spam" || low === "junk" || low === "junk email" || low === "junkemail" || low === "[gmail]/spam")
        return "Spam";
    if (low === "archive" || low === "all mail" || low === "[gmail]/all mail")
        return "Archive";
    if (low === "snoozed")
        return "Snoozed";
    if (low === "starred")
        return "Starred";
    if (low === "important")
        return "Important";
    if (low === "all" || low === "all_mail")
        return "All";
    if (low === "unread")
        return "Unread";
    return raw;
}
function normalizeThreadSubject(subject) {
    return String(subject || "")
        .replace(/^(re|fwd|fw)\s*:\s*/gi, "")
        .replace(/^(re|fwd|fw)\s*:\s*/gi, "")
        .trim()
        .toLowerCase();
}
function parseFromParts(fromRaw) {
    const val = String(fromRaw || "Unknown Sender").trim();
    const angle = val.match(/^(.*?)\s*<([^>]+)>$/);
    if (angle) {
        return {
            name: angle[1].replace(/^["']|["']$/g, "").trim() || null,
            address: angle[2].trim().toLowerCase(),
            formatted: val,
        };
    }
    return {
        name: null,
        address: val.includes("@") ? val.toLowerCase() : null,
        formatted: val,
    };
}
function toEmailArray(val) {
    if (!val)
        return [];
    if (Array.isArray(val))
        return val.map((v) => String(v).trim()).filter(Boolean);
    return String(val)
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
}
/**
 * Shared DB cache manager for all mail protocols supporting 20,000+ / multi-lakh mailboxes
 * with search operators, priority categories, threading, snooze, labels, and automated rules.
 */
class MailCacheService {
    static async upsertFolderMessages(params) {
        const folderDelegate = prisma_1.rawPrisma?.userEmailFolder;
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        const accountId = params.acc?.id;
        if (!accountId || !params.acc?.tenantId || !params.acc?.userId)
            return;
        const canonicalFolder = normalizeCanonicalFolderKey(params.folderKey);
        let folderId = null;
        if (folderDelegate && typeof folderDelegate.findFirst === "function") {
            try {
                const existingFolder = await folderDelegate.findFirst({
                    where: { accountId, folderKey: canonicalFolder },
                });
                const remoteTotalCount = Math.max(Number(params.remoteTotal || 0), Number(existingFolder?.remoteTotalCount || 0));
                if (existingFolder) {
                    folderId = existingFolder.id;
                    const nextOldest = params.oldestSyncedUid !== undefined && params.oldestSyncedUid !== null
                        ? existingFolder.oldestSyncedUid
                            ? Math.min(existingFolder.oldestSyncedUid, params.oldestSyncedUid)
                            : params.oldestSyncedUid
                        : existingFolder.oldestSyncedUid;
                    await folderDelegate.update({
                        where: { id: existingFolder.id },
                        data: {
                            remoteTotalCount,
                            oldestSyncedUid: nextOldest,
                            lastSyncedAt: new Date(),
                        },
                    });
                }
                else if (typeof folderDelegate.upsert === "function") {
                    const created = await folderDelegate.upsert({
                        where: { accountId_remoteFolderId: { accountId, remoteFolderId: canonicalFolder } },
                        create: {
                            tenantId: params.acc.tenantId,
                            userId: params.acc.userId,
                            accountId,
                            remoteFolderId: canonicalFolder,
                            folderKey: canonicalFolder,
                            displayName: canonicalFolder === "INBOX" ? "Inbox" : canonicalFolder,
                            totalCount: remoteTotalCount,
                            remoteTotalCount,
                            oldestSyncedUid: params.oldestSyncedUid ?? null,
                            lastSyncedAt: new Date(),
                        },
                        update: {
                            remoteTotalCount,
                            oldestSyncedUid: params.oldestSyncedUid ?? undefined,
                            lastSyncedAt: new Date(),
                        },
                    });
                    folderId = created.id;
                }
            }
            catch { }
        }
        if (!msgDelegate || typeof msgDelegate.upsert !== "function")
            return;
        const upsertedExternalIds = [];
        for (const item of params.items) {
            const extId = String(item.uid || "").trim();
            if (!extId)
                continue;
            const parsedFrom = parseFromParts(item.from);
            const parsedDate = item.date ? new Date(item.date) : null;
            const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : new Date();
            const extUidNum = item.externalUid ?? (/^\d+$/.test(extId) ? parseInt(extId, 10) : null);
            const category = (0, mail_rules_and_search_service_1.classifyMessageCategory)({
                from: item.from,
                subject: item.subject,
                snippet: item.snippet,
            });
            try {
                await msgDelegate.upsert({
                    where: { accountId_externalMessageId: { accountId, externalMessageId: extId } },
                    create: {
                        tenantId: params.acc.tenantId,
                        userId: params.acc.userId,
                        accountId,
                        folderId,
                        folderKey: canonicalFolder,
                        externalMessageId: extId,
                        externalUid: Number.isFinite(extUidNum) ? extUidNum : null,
                        internetMessageId: item.internetMessageId || null,
                        conversationId: item.conversationId || normalizeThreadSubject(item.subject) || null,
                        subject: item.subject || "(No Subject)",
                        fromName: parsedFrom.name,
                        fromAddress: parsedFrom.address,
                        fromFormatted: parsedFrom.formatted.slice(0, 512),
                        toRecipients: toEmailArray(item.to),
                        ccRecipients: item.cc ? toEmailArray(item.cc) : undefined,
                        receivedAt: validDate,
                        isRead: !item.unread,
                        isStarred: Boolean(item.starred),
                        isImportant: Boolean(item.isImportant),
                        isDraft: Boolean(item.isDraft || canonicalFolder === "Drafts"),
                        category,
                        hasAttachments: Boolean(item.hasAttachments || (item.attachmentCount && item.attachmentCount > 0)),
                        attachmentCount: Number(item.attachmentCount || (item.hasAttachments ? 1 : 0)),
                        snippet: item.snippet || null,
                        isDeleted: false,
                    },
                    update: {
                        folderId,
                        subject: item.subject || "(No Subject)",
                        fromName: parsedFrom.name,
                        fromAddress: parsedFrom.address,
                        fromFormatted: parsedFrom.formatted.slice(0, 512),
                        isRead: !item.unread,
                        ...(item.starred !== undefined ? { isStarred: Boolean(item.starred) } : {}),
                        ...(item.hasAttachments !== undefined ? { hasAttachments: Boolean(item.hasAttachments) } : {}),
                        ...(item.attachmentCount !== undefined ? { attachmentCount: Number(item.attachmentCount) } : {}),
                        ...(item.snippet ? { snippet: item.snippet } : {}),
                        isDeleted: false,
                    },
                });
                upsertedExternalIds.push(extId);
            }
            catch { }
        }
        if (upsertedExternalIds.length > 0 && canonicalFolder === "INBOX") {
            await mail_rules_and_search_service_1.MailRulesService.evaluateForAccountMessages({
                accountId,
                tenantId: params.acc.tenantId,
                userId: params.acc.userId,
                externalMessageIds: upsertedExternalIds,
            }).catch(() => { });
        }
    }
    static async persistMessageDetail(params) {
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        if (!msgDelegate || typeof msgDelegate.updateMany !== "function")
            return;
        await msgDelegate
            .updateMany({
            where: {
                accountId: params.accountId,
                tenantId: params.tenantId,
                userId: params.userId,
                externalMessageId: String(params.uid),
            },
            data: {
                ...(params.text !== undefined ? { bodyText: params.text } : {}),
                ...(params.html !== undefined ? { bodyHtml: params.html } : {}),
                ...(params.rawHeadersText !== undefined ? { rawHeadersText: params.rawHeadersText } : {}),
                ...(params.internetMessageId !== undefined ? { internetMessageId: params.internetMessageId } : {}),
                ...(params.attachments !== undefined
                    ? {
                        hasAttachments: params.attachments.length > 0,
                        attachmentCount: params.attachments.length,
                        attachmentsJson: params.attachments,
                    }
                    : {}),
            },
        })
            .catch(() => { });
    }
    static async applyLocalMutation(params) {
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        if (!msgDelegate || typeof msgDelegate.updateMany !== "function" || params.uids.length === 0)
            return;
        const where = {
            accountId: params.accountId,
            tenantId: params.tenantId,
            userId: params.userId,
            externalMessageId: { in: params.uids.map(String) },
        };
        if (params.action === "apply_label" || params.action === "remove_label") {
            const labelName = String(params.label || "").trim();
            if (!labelName)
                return;
            const rows = await msgDelegate.findMany({ where, select: { id: true, labelsJson: true } }).catch(() => []);
            for (const r of rows) {
                const cur = Array.isArray(r.labelsJson) ? r.labelsJson.map(String) : [];
                const next = params.action === "apply_label"
                    ? Array.from(new Set([...cur, labelName]))
                    : cur.filter((l) => l !== labelName);
                await msgDelegate.update({ where: { id: r.id }, data: { labelsJson: next } }).catch(() => { });
            }
            return;
        }
        if (params.action === "snooze" && params.snoozedUntil) {
            const rows = await msgDelegate.findMany({ where, select: { id: true, folderKey: true } }).catch(() => []);
            const until = new Date(params.snoozedUntil);
            if (Number.isNaN(until.getTime()))
                return;
            for (const r of rows) {
                await msgDelegate
                    .update({
                    where: { id: r.id },
                    data: {
                        preSnoozeFolderKey: r.folderKey && r.folderKey !== "Snoozed" ? r.folderKey : "INBOX",
                        folderKey: "Snoozed",
                        snoozedUntil: until,
                    },
                })
                    .catch(() => { });
            }
            return;
        }
        const data = {};
        if (params.action === "mark_read")
            data.isRead = true;
        else if (params.action === "mark_unread")
            data.isRead = false;
        else if (params.action === "star")
            data.isStarred = true;
        else if (params.action === "unstar")
            data.isStarred = false;
        else if (params.action === "mark_important")
            data.isImportant = true;
        else if (params.action === "unmark_important")
            data.isImportant = false;
        else if (params.action === "trash")
            data.folderKey = "Trash";
        else if (params.action === "archive")
            data.folderKey = "Archive";
        else if (params.action === "report_spam")
            data.folderKey = "Spam";
        else if (params.action === "not_spam" || params.action === "restore")
            data.folderKey = "INBOX";
        else if (params.action === "move" && params.targetFolder)
            data.folderKey = normalizeCanonicalFolderKey(params.targetFolder);
        else if (params.action === "delete")
            data.isDeleted = true;
        if (Object.keys(data).length > 0) {
            await msgDelegate.updateMany({ where, data }).catch(() => { });
        }
    }
    static async queryMessages(params) {
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        if (!msgDelegate || typeof msgDelegate.findMany !== "function")
            return null;
        const canonicalFolder = normalizeCanonicalFolderKey(params.folderKey);
        const whereClause = {
            tenantId: params.acc.tenantId,
            userId: params.acc.userId,
            accountId: params.acc.id,
            isDeleted: false,
        };
        if (canonicalFolder === "Starred") {
            whereClause.isStarred = true;
        }
        else if (canonicalFolder === "Important") {
            whereClause.isImportant = true;
        }
        else if (canonicalFolder === "Unread") {
            whereClause.isRead = false;
            whereClause.folderKey = { notIn: ["Trash", "Spam"] };
        }
        else if (canonicalFolder === "All") {
            whereClause.folderKey = { notIn: ["Trash", "Spam"] };
        }
        else {
            whereClause.folderKey = canonicalFolder;
        }
        const filter = String(params.filter || "all").toLowerCase();
        if (filter === "unread")
            whereClause.isRead = false;
        else if (filter === "starred")
            whereClause.isStarred = true;
        else if (filter === "important")
            whereClause.isImportant = true;
        else if (filter === "has_attachments")
            whereClause.hasAttachments = true;
        if (params.category && ["primary", "updates", "promotions"].includes(params.category.toLowerCase()) && canonicalFolder === "INBOX") {
            whereClause.category = params.category.toLowerCase();
        }
        const activeLabel = params.label?.trim();
        const parsedSearch = (0, mail_rules_and_search_service_1.parseMailSearchQuery)(params.q || "");
        if (parsedSearch.from) {
            whereClause.AND = [
                ...(whereClause.AND || []),
                {
                    OR: [
                        { fromFormatted: { contains: parsedSearch.from, mode: "insensitive" } },
                        { fromAddress: { contains: parsedSearch.from, mode: "insensitive" } },
                    ],
                },
            ];
        }
        if (parsedSearch.subject) {
            whereClause.AND = [
                ...(whereClause.AND || []),
                { subject: { contains: parsedSearch.subject, mode: "insensitive" } },
            ];
        }
        if (parsedSearch.hasAttachment)
            whereClause.hasAttachments = true;
        if (parsedSearch.isUnread !== undefined)
            whereClause.isRead = !parsedSearch.isUnread;
        if (parsedSearch.isStarred)
            whereClause.isStarred = true;
        if (parsedSearch.isImportant)
            whereClause.isImportant = true;
        if (parsedSearch.afterDate || parsedSearch.beforeDate) {
            whereClause.receivedAt = {
                ...(parsedSearch.afterDate ? { gte: parsedSearch.afterDate } : {}),
                ...(parsedSearch.beforeDate ? { lte: parsedSearch.beforeDate } : {}),
            };
        }
        if (parsedSearch.freeText) {
            const ft = parsedSearch.freeText;
            whereClause.AND = [
                ...(whereClause.AND || []),
                {
                    OR: [
                        { subject: { contains: ft, mode: "insensitive" } },
                        { fromFormatted: { contains: ft, mode: "insensitive" } },
                        { fromAddress: { contains: ft, mode: "insensitive" } },
                        { snippet: { contains: ft, mode: "insensitive" } },
                        { bodyText: { contains: ft, mode: "insensitive" } },
                    ],
                },
            ];
        }
        // Apply JSON array / text post-filter only if label/to/filename operator present
        const needPostFilter = Boolean(activeLabel || parsedSearch.label || parsedSearch.to || parsedSearch.filename);
        const [dbCount, dbRows] = await Promise.all([
            typeof msgDelegate.count === "function" ? msgDelegate.count({ where: whereClause }) : Promise.resolve(0),
            msgDelegate.findMany({
                where: whereClause,
                orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
                skip: needPostFilter ? 0 : (params.page - 1) * params.limit,
                take: needPostFilter ? 250 : params.limit,
            }),
        ]);
        let rows = dbRows;
        if (needPostFilter) {
            const targetLabel = (activeLabel || parsedSearch.label || "").toLowerCase();
            const targetTo = (parsedSearch.to || "").toLowerCase();
            const targetFilename = (parsedSearch.filename || "").toLowerCase();
            rows = dbRows.filter((m) => {
                if (targetLabel) {
                    const labels = Array.isArray(m.labelsJson) ? m.labelsJson.map((l) => String(l).toLowerCase()) : [];
                    if (!labels.includes(targetLabel))
                        return false;
                }
                if (targetTo) {
                    const toStr = Array.isArray(m.toRecipients) ? m.toRecipients.join(", ").toLowerCase() : "";
                    if (!toStr.includes(targetTo))
                        return false;
                }
                if (targetFilename) {
                    const atts = Array.isArray(m.attachmentsJson)
                        ? m.attachmentsJson.map((a) => String(a?.filename || "").toLowerCase())
                        : [];
                    if (!atts.some((f) => f.includes(targetFilename)))
                        return false;
                }
                return true;
            });
        }
        const effectiveTotal = needPostFilter
            ? rows.length
            : !params.q &&
                filter === "all" &&
                !params.category &&
                canonicalFolder === "INBOX" &&
                params.remoteTotalOverride &&
                params.remoteTotalOverride > dbCount
                ? params.remoteTotalOverride
                : dbCount;
        const slicedRows = needPostFilter
            ? rows.slice((params.page - 1) * params.limit, params.page * params.limit)
            : rows;
        const totalPages = Math.max(1, Math.ceil(effectiveTotal / params.limit));
        return {
            messages: slicedRows.map((m) => ({
                uid: String(m.externalMessageId),
                internetMessageId: m.internetMessageId || null,
                conversationId: m.conversationId || null,
                subject: m.subject || "(No Subject)",
                from: m.fromFormatted || m.fromAddress || "Unknown Sender",
                to: Array.isArray(m.toRecipients) && m.toRecipients.length > 0
                    ? m.toRecipients.join(", ")
                    : params.acc.email || "",
                cc: Array.isArray(m.ccRecipients) && m.ccRecipients.length > 0 ? m.ccRecipients.join(", ") : undefined,
                date: m.receivedAt ? new Date(m.receivedAt).toISOString() : "Recent",
                unread: !m.isRead,
                isRead: Boolean(m.isRead),
                starred: Boolean(m.isStarred),
                isStarred: Boolean(m.isStarred),
                isImportant: Boolean(m.isImportant),
                isDraft: Boolean(m.isDraft),
                category: String(m.category || "primary"),
                labels: Array.isArray(m.labelsJson) ? m.labelsJson.map(String) : [],
                snoozedUntil: m.snoozedUntil ? new Date(m.snoozedUntil).toISOString() : null,
                hasAttachments: Boolean(m.hasAttachments),
                attachmentCount: Number(m.attachmentCount || 0),
                snippet: m.snippet || "",
            })),
            total: effectiveTotal,
            page: params.page,
            limit: params.limit,
            totalPages,
            hasMore: params.page < totalPages,
        };
    }
    /**
     * Returns all messages belonging to the same conversation thread ordered chronologically.
     */
    static async getConversationThread(params) {
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        if (!msgDelegate || typeof msgDelegate.findFirst !== "function")
            return [];
        const seed = await msgDelegate.findFirst({
            where: {
                accountId: params.accountId,
                tenantId: params.tenantId,
                userId: params.userId,
                externalMessageId: String(params.uid),
            },
        });
        const convId = seed?.conversationId || normalizeThreadSubject(seed?.subject || params.subject);
        if (!convId)
            return seed ? [seed] : [];
        return msgDelegate.findMany({
            where: {
                accountId: params.accountId,
                tenantId: params.tenantId,
                userId: params.userId,
                isDeleted: false,
                conversationId: convId,
            },
            orderBy: [{ receivedAt: "asc" }, { createdAt: "asc" }],
            take: 30,
        });
    }
}
exports.MailCacheService = MailCacheService;
