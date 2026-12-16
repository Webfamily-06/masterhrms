"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailRulesService = void 0;
exports.parseMailSearchQuery = parseMailSearchQuery;
exports.classifyMessageCategory = classifyMessageCategory;
exports.parseIcsEvent = parseIcsEvent;
exports.detectCalendarInviteInEmail = detectCalendarInviteInEmail;
const prisma_1 = require("../../prisma");
/**
 * Parses Gmail/Outlook-style mail search operators:
 * `from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `is:starred`,
 * `is:important`, `label:`, `after:YYYY-MM-DD`, `before:YYYY-MM-DD`, `filename:`
 */
function parseMailSearchQuery(raw) {
    const result = { freeText: "" };
    const input = String(raw || "").trim();
    if (!input)
        return result;
    const remainderTokens = [];
    const tokenRe = /(\w+:(?:"[^"]*"|[^\s]+))|("[^"]*")|([^\s]+)/g;
    let match;
    while ((match = tokenRe.exec(input)) !== null) {
        const token = match[0];
        const opMatch = token.match(/^([a-zA-Z]+):(.*)$/);
        if (!opMatch) {
            remainderTokens.push(token.replace(/^"|"$/g, ""));
            continue;
        }
        const op = opMatch[1].toLowerCase();
        const val = opMatch[2].replace(/^"|"$/g, "").trim();
        if (!val)
            continue;
        if (op === "from")
            result.from = val;
        else if (op === "to")
            result.to = val;
        else if (op === "subject")
            result.subject = val;
        else if (op === "filename")
            result.filename = val;
        else if (op === "label" || op === "category")
            result.label = val;
        else if (op === "has" && (val.toLowerCase() === "attachment" || val.toLowerCase() === "attachments")) {
            result.hasAttachment = true;
        }
        else if (op === "is") {
            const low = val.toLowerCase();
            if (low === "unread")
                result.isUnread = true;
            else if (low === "read")
                result.isUnread = false;
            else if (low === "starred")
                result.isStarred = true;
            else if (low === "important")
                result.isImportant = true;
        }
        else if (op === "after") {
            const d = new Date(val);
            if (!Number.isNaN(d.getTime()))
                result.afterDate = d;
        }
        else if (op === "before") {
            const d = new Date(val);
            if (!Number.isNaN(d.getTime()))
                result.beforeDate = d;
        }
        else {
            remainderTokens.push(token);
        }
    }
    result.freeText = remainderTokens.join(" ").trim();
    return result;
}
/**
 * Classifies an incoming email into `primary`, `updates`, or `promotions` cleanly
 * for Priority Inbox tabs without external latency.
 */
function classifyMessageCategory(msg) {
    const combined = `${msg.from || ""} ${msg.subject || ""} ${msg.snippet || ""}`.toLowerCase();
    if (/\b(unsubscribe|newsletter|promo|promotion|discount|sale|offer|coupon|deal of the day|marketing|webinar invite)\b/.test(combined)) {
        return "promotions";
    }
    if (/\b(noreply|no-reply|notifications@|alerts@|billing@|invoice|receipt|payment|order #|shipment|tracking|security alert|verification code|otp|github|vercel|jira|linear)\b/.test(combined)) {
        return "updates";
    }
    return "primary";
}
function unfoldIcsLines(rawIcs) {
    const normalized = String(rawIcs || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const rawLines = normalized.split("\n");
    const unfolded = [];
    for (const line of rawLines) {
        if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
            unfolded[unfolded.length - 1] += line.slice(1);
        }
        else {
            unfolded.push(line);
        }
    }
    return unfolded;
}
function unescapeIcsText(val) {
    return String(val || "")
        .replace(/\\n/gi, "\n")
        .replace(/\\,/g, ",")
        .replace(/\\;/g, ";")
        .replace(/\\\\/g, "\\")
        .trim();
}
function parseIcsDateTime(raw) {
    const clean = String(raw || "").trim();
    if (!clean)
        return undefined;
    // YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
    const dtMatch = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i);
    if (dtMatch) {
        const [, y, m, d, hh, mm, ss, z] = dtMatch;
        const iso = `${y}-${m}-${d}T${hh}:${mm}:${ss}${z ? "Z" : ""}`;
        const parsed = new Date(iso);
        return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
    }
    // YYYYMMDD (all-day date)
    const dMatch = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (dMatch) {
        const [, y, m, d] = dMatch;
        const parsed = new Date(`${y}-${m}-${d}T09:00:00`);
        return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
    }
    const fallback = new Date(clean);
    return Number.isNaN(fallback.getTime()) ? undefined : fallback.toISOString();
}
function parseIcsEvent(rawIcs) {
    const lines = unfoldIcsLines(rawIcs);
    let inVevent = false;
    let method;
    const props = {};
    const attendees = [];
    for (const line of lines) {
        const upper = line.trim().toUpperCase();
        if (upper.startsWith("METHOD:") && !inVevent) {
            method = line.slice(line.indexOf(":") + 1).trim().toUpperCase();
            continue;
        }
        if (upper === "BEGIN:VEVENT") {
            inVevent = true;
            continue;
        }
        if (upper === "END:VEVENT") {
            break;
        }
        if (!inVevent)
            continue;
        const colonIdx = line.indexOf(":");
        if (colonIdx <= 0)
            continue;
        const keyPart = line.slice(0, colonIdx);
        const valPart = line.slice(colonIdx + 1);
        const propName = keyPart.split(";")[0].trim().toUpperCase();
        if (propName === "ATTENDEE") {
            const addr = valPart.replace(/^mailto:/i, "").trim();
            if (addr)
                attendees.push(addr);
        }
        else if (!(propName in props)) {
            props[propName] = valPart;
        }
    }
    if (!inVevent && !props.SUMMARY && !props.DTSTART)
        return null;
    const description = props.DESCRIPTION ? unescapeIcsText(props.DESCRIPTION) : undefined;
    const meetRegex = /https:\/\/(?:meet\.google\.com\/[a-z0-9-]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s<"']+|[\w.-]*zoom\.us\/j\/[^\s<"']+)/i;
    const loc = props.LOCATION ? unescapeIcsText(props.LOCATION) : undefined;
    const meetFromProps = (loc && loc.match(meetRegex)?.[0]) ||
        (description && description.match(meetRegex)?.[0]) ||
        (props.URL && props.URL.match(/^https?:\/\//i) ? props.URL.trim() : undefined);
    return {
        title: props.SUMMARY ? unescapeIcsText(props.SUMMARY) : undefined,
        description,
        startDate: props.DTSTART ? parseIcsDateTime(props.DTSTART) : undefined,
        endDate: props.DTEND ? parseIcsDateTime(props.DTEND) : undefined,
        location: loc,
        meetingLink: meetFromProps,
        organizer: props.ORGANIZER ? props.ORGANIZER.replace(/^mailto:/i, "").trim() : undefined,
        uid: props.UID ? props.UID.trim() : undefined,
        method,
        attendees: attendees.length > 0 ? attendees : undefined,
        source: "ics",
    };
}
function detectCalendarInviteInEmail(params) {
    const icsCandidate = params.icsText ||
        (params.text && /BEGIN:VEVENT/i.test(params.text) ? params.text : undefined);
    const parsedIcs = icsCandidate ? parseIcsEvent(icsCandidate) : null;
    const hasIcsAttachment = (params.attachments || []).some((a) => /\.ics$/i.test(String(a.filename || "")) ||
        /text\/calendar|application\/ics/i.test(String(a.contentType || "")));
    const body = `${params.subject || ""}\n${params.text || ""}\n${params.html || ""}`;
    const meetMatch = body.match(/https:\/\/(?:meet\.google\.com\/[a-z0-9-]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s<"']+|[\w.-]*zoom\.us\/j\/[^\s<"']+)/i);
    const looksLikeInvite = Boolean(parsedIcs) ||
        hasIcsAttachment ||
        Boolean(meetMatch) ||
        /\b(invitation:|calendar invite|when:\s|rsvp|join zoom meeting|microsoft teams meeting|google meet)\b/i.test(body);
    if (!looksLikeInvite)
        return { detected: false };
    return {
        detected: true,
        title: parsedIcs?.title ||
            String(params.subject || "Meeting from Email").replace(/^(invitation:|re:|fwd:)\s*/i, "").trim(),
        description: parsedIcs?.description,
        startDate: parsedIcs?.startDate,
        endDate: parsedIcs?.endDate,
        location: parsedIcs?.location,
        meetingLink: parsedIcs?.meetingLink || (meetMatch ? meetMatch[0] : undefined),
        organizer: parsedIcs?.organizer || params.from,
        uid: parsedIcs?.uid,
        method: parsedIcs?.method,
        attendees: parsedIcs?.attendees,
        source: parsedIcs ? "ics" : "body",
    };
}
class MailRulesService {
    /**
     * Applies blocked senders, muted threads, and user-defined filter rules against cached messages.
     */
    static async evaluateForAccountMessages(params) {
        const accDelegate = prisma_1.rawPrisma?.userEmailAccount;
        const msgDelegate = prisma_1.rawPrisma?.userEmailMessage;
        const ruleDelegate = prisma_1.rawPrisma?.userEmailRule;
        if (!accDelegate || !msgDelegate || typeof msgDelegate.findMany !== "function") {
            return { evaluated: 0, matched: 0 };
        }
        const account = await accDelegate.findFirst({
            where: { id: params.accountId, tenantId: params.tenantId, userId: params.userId },
            select: { id: true, blockedSendersJson: true, mutedThreadsJson: true },
        });
        if (!account)
            return { evaluated: 0, matched: 0 };
        const blockedSet = new Set(Array.isArray(account.blockedSendersJson)
            ? account.blockedSendersJson.map((s) => String(s).toLowerCase().trim()).filter(Boolean)
            : []);
        const mutedSet = new Set(Array.isArray(account.mutedThreadsJson)
            ? account.mutedThreadsJson.map((s) => String(s).trim()).filter(Boolean)
            : []);
        const rules = ruleDelegate
            ? await ruleDelegate
                .findMany({
                where: { accountId: params.accountId, tenantId: params.tenantId, userId: params.userId, isActive: true },
                orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
            })
                .catch(() => [])
            : [];
        if (blockedSet.size === 0 && mutedSet.size === 0 && rules.length === 0) {
            return { evaluated: 0, matched: 0 };
        }
        const messages = await msgDelegate.findMany({
            where: {
                accountId: params.accountId,
                tenantId: params.tenantId,
                userId: params.userId,
                isDeleted: false,
                ...(params.externalMessageIds && params.externalMessageIds.length > 0
                    ? { externalMessageId: { in: params.externalMessageIds } }
                    : { folderKey: "INBOX" }),
            },
            take: 100,
        });
        let matched = 0;
        const ruleHitCounts = new Map();
        for (const msg of messages) {
            const updateData = {};
            const fromLow = String(msg.fromAddress || msg.fromFormatted || "").toLowerCase();
            const fromDomain = fromLow.includes("@") ? fromLow.split("@")[1]?.replace(/>.*/, "").trim() : "";
            if (blockedSet.size > 0 &&
                (blockedSet.has(fromLow) || (fromDomain && blockedSet.has(fromDomain)) || (fromDomain && blockedSet.has(`@${fromDomain}`)))) {
                updateData.folderKey = "Spam";
                updateData.isRead = true;
            }
            if (msg.conversationId && mutedSet.has(String(msg.conversationId))) {
                updateData.isRead = true;
                if (msg.folderKey === "INBOX")
                    updateData.folderKey = "Archive";
            }
            const toText = Array.isArray(msg.toRecipients) ? msg.toRecipients.join(", ").toLowerCase() : "";
            const subjLow = String(msg.subject || "").toLowerCase();
            const bodyLow = `${subjLow} ${String(msg.snippet || "").toLowerCase()} ${String(msg.bodyText || "").toLowerCase()}`;
            for (const rule of rules) {
                const cond = (rule.conditions || {});
                const act = (rule.actions || {});
                if (cond.from && !fromLow.includes(cond.from.toLowerCase()))
                    continue;
                if (cond.to && !toText.includes(cond.to.toLowerCase()))
                    continue;
                if (cond.subject && !subjLow.includes(cond.subject.toLowerCase()))
                    continue;
                if (cond.contains && !bodyLow.includes(cond.contains.toLowerCase()))
                    continue;
                if (cond.notContains && bodyLow.includes(cond.notContains.toLowerCase()))
                    continue;
                if (cond.hasAttachment === true && !msg.hasAttachments)
                    continue;
                ruleHitCounts.set(rule.id, (ruleHitCounts.get(rule.id) || 0) + 1);
                if (act.moveFolder)
                    updateData.folderKey = act.moveFolder;
                if (act.archive)
                    updateData.folderKey = "Archive";
                if (act.delete)
                    updateData.folderKey = "Trash";
                if (act.markRead)
                    updateData.isRead = true;
                if (act.star)
                    updateData.isStarred = true;
                if (act.markImportant)
                    updateData.isImportant = true;
                if (act.applyLabel) {
                    const existingLabels = Array.isArray(msg.labelsJson) ? msg.labelsJson.map(String) : [];
                    if (!existingLabels.includes(act.applyLabel)) {
                        updateData.labelsJson = [...existingLabels, act.applyLabel];
                    }
                }
            }
            if (Object.keys(updateData).length > 0) {
                matched += 1;
                await msgDelegate.update({ where: { id: msg.id }, data: updateData }).catch(() => { });
            }
        }
        for (const [ruleId, count] of ruleHitCounts.entries()) {
            await ruleDelegate
                .update({
                where: { id: ruleId },
                data: { matchCount: { increment: count }, lastExecutedAt: new Date() },
            })
                .catch(() => { });
        }
        return { evaluated: messages.length, matched };
    }
}
exports.MailRulesService = MailRulesService;
