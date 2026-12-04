"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EntityChatBridgeService = void 0;
const prisma_1 = require("../../prisma");
const chat_service_1 = require("../chat.service");
const db = (prisma_1.rawPrisma || prisma_1.prisma);
class EntityChatBridgeService {
    static formatThreadId(groupId) {
        return `group_${groupId}`;
    }
    /**
     * Ensures a real ChatGroup exists for a workspace entity (Project, CRM Deal, Support Ticket)
     * and returns `{ group, threadId, created }`.
     */
    static async ensureEntityChatGroup(params) {
        const { tenantId, category, sourceEntityId, name, description } = params;
        if (!tenantId || !sourceEntityId)
            return null;
        let ownerId = params.ownerUserId ? String(params.ownerUserId).trim() : "";
        const memberSet = new Set((params.memberUserIds || []).map((u) => String(u || "").trim()).filter(Boolean));
        if (ownerId)
            memberSet.add(ownerId);
        if (!ownerId) {
            const firstMember = Array.from(memberSet)[0];
            if (firstMember) {
                ownerId = firstMember;
            }
            else {
                const tenantUser = await db.profile.findFirst({
                    where: { tenantId },
                    select: { userId: true },
                });
                ownerId = tenantUser?.userId || "";
            }
        }
        if (!ownerId)
            return null;
        memberSet.add(ownerId);
        let existing = await db.chatGroup.findFirst({
            where: { tenantId, category, sourceEntityId },
            include: { members: true },
        });
        if (existing) {
            const existingMemberIds = new Set(existing.members.map((m) => String(m.userId)));
            const missingIds = Array.from(memberSet).filter((uid) => !existingMemberIds.has(uid));
            if (missingIds.length > 0) {
                await db.chatGroupMember.createMany({
                    data: missingIds.map((uid) => ({
                        tenantId,
                        groupId: existing.id,
                        userId: uid,
                        role: "member",
                    })),
                    skipDuplicates: true,
                });
                existing = await db.chatGroup.findUnique({
                    where: { id: existing.id },
                    include: { members: true },
                });
            }
            if (category === "project") {
                await db.project
                    .updateMany({
                    where: { id: sourceEntityId, tenantId, OR: [{ chatGroupId: null }, { chatGroupId: { not: existing.id } }] },
                    data: { chatGroupId: existing.id },
                })
                    .catch(() => { });
            }
            return {
                group: existing,
                threadId: this.formatThreadId(existing.id),
                created: false,
            };
        }
        const memberIds = Array.from(memberSet);
        const createdGroup = await db.$transaction(async (tx) => {
            const group = await tx.chatGroup.create({
                data: {
                    tenantId,
                    name: String(name || `${category} workspace`).slice(0, 140),
                    description: description ? String(description).slice(0, 480) : null,
                    createdById: ownerId,
                    ownerId,
                    category,
                    sourceEntityId,
                    maxMembers: 250,
                },
            });
            await tx.chatGroupMember.createMany({
                data: memberIds.map((uid) => ({
                    tenantId,
                    groupId: group.id,
                    userId: uid,
                    role: uid === ownerId ? "owner" : "member",
                })),
                skipDuplicates: true,
            });
            await tx.chatMessage.create({
                data: {
                    tenantId,
                    threadId: `group_${group.id}`,
                    senderId: ownerId,
                    senderName: "Workspace Assistant",
                    content: `Connected group chat room for "${group.name}". Messages here sync directly with Chat.`,
                    isSystemEvent: true,
                    eventType: "group_created",
                    eventMetadata: { category, sourceEntityId },
                },
            });
            if (category === "project") {
                await tx.project
                    .updateMany({
                    where: { id: sourceEntityId, tenantId },
                    data: { chatGroupId: group.id },
                })
                    .catch(() => { });
            }
            return group;
        });
        const fullGroup = await db.chatGroup.findUnique({
            where: { id: createdGroup.id },
            include: { members: true },
        });
        await chat_service_1.ChatService.emitToAuthorizedThread({
            tenantId,
            threadId: this.formatThreadId(createdGroup.id),
            event: "chat:group_created",
            payload: { group: fullGroup },
            participantUserIds: memberIds,
        }).catch(() => { });
        return {
            group: fullGroup,
            threadId: this.formatThreadId(createdGroup.id),
            created: true,
        };
    }
    /**
     * Synchronizes entity team membership directly into the linked ChatGroupMember table.
     */
    static async syncEntityChatMembers(params) {
        const { tenantId, category, sourceEntityId, memberUserIds, addOnly = true } = params;
        const cleanIds = Array.from(new Set((memberUserIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
        const group = await db.chatGroup.findFirst({
            where: { tenantId, category, sourceEntityId },
            include: { members: true },
        });
        if (!group)
            return;
        const currentIds = new Set(group.members.map((m) => String(m.userId)));
        const toAdd = cleanIds.filter((uid) => !currentIds.has(uid));
        if (toAdd.length > 0) {
            await db.chatGroupMember.createMany({
                data: toAdd.map((uid) => ({
                    tenantId,
                    groupId: group.id,
                    userId: uid,
                    role: "member",
                })),
                skipDuplicates: true,
            });
        }
        if (!addOnly && cleanIds.length > 0) {
            const keepSet = new Set(cleanIds);
            if (group.ownerId)
                keepSet.add(String(group.ownerId));
            await db.chatGroupMember.deleteMany({
                where: {
                    tenantId,
                    groupId: group.id,
                    userId: { notIn: Array.from(keepSet) },
                },
            });
        }
    }
    /**
     * Updates linked ChatGroup metadata when the parent entity renames or archives.
     */
    static async updateEntityChatMetadata(params) {
        const { tenantId, category, sourceEntityId, name, description, isArchived } = params;
        const data = {};
        if (name !== undefined)
            data.name = String(name).slice(0, 140);
        if (description !== undefined)
            data.description = description ? String(description).slice(0, 480) : null;
        if (isArchived !== undefined)
            data.isArchived = Boolean(isArchived);
        if (Object.keys(data).length === 0)
            return;
        await db.chatGroup
            .updateMany({
            where: { tenantId, category, sourceEntityId },
            data,
        })
            .catch(() => { });
    }
    /**
     * Posts a message into the entity's linked ChatGroup thread and broadcasts over Socket/Pusher.
     */
    static async postEntityChatMessage(params) {
        const cleanSenderId = params.senderUserId ? String(params.senderUserId).trim() : "";
        const ens = await this.ensureEntityChatGroup({
            tenantId: params.tenantId,
            category: params.category,
            sourceEntityId: params.sourceEntityId,
            name: `${params.category} Discussion`,
            ownerUserId: cleanSenderId || undefined,
            memberUserIds: cleanSenderId ? [cleanSenderId] : [],
        });
        if (!ens) {
            throw new Error("Could not resolve linked ChatGroup.");
        }
        const { group, threadId } = ens;
        let replySnapshot = null;
        if (params.replyToId) {
            const parentMsg = await db.chatMessage.findFirst({
                where: { id: params.replyToId, tenantId: params.tenantId, threadId },
            });
            if (parentMsg) {
                replySnapshot = {
                    id: parentMsg.id,
                    senderName: parentMsg.senderName,
                    content: String(parentMsg.content || "").slice(0, 140),
                };
            }
        }
        const msg = await db.chatMessage.create({
            data: {
                tenantId: params.tenantId,
                threadId,
                senderId: cleanSenderId || String(group.ownerId || "system"),
                senderName: params.senderName,
                senderAvatar: params.senderAvatar || null,
                content: params.content,
                replyToId: params.replyToId || null,
                replyTo: replySnapshot,
                isSystemEvent: Boolean(params.isSystemEvent),
                eventType: params.eventType || null,
            },
        });
        await db.chatGroup
            .update({
            where: { id: group.id },
            data: { updatedAt: new Date() },
        })
            .catch(() => { });
        const participantUserIds = (group.members || []).map((m) => String(m.userId));
        await chat_service_1.ChatService.emitToAuthorizedThread({
            tenantId: params.tenantId,
            threadId,
            event: "chat:message",
            payload: msg,
            participantUserIds,
        }).catch(() => { });
        return { message: msg, groupId: group.id, threadId };
    }
    /**
     * Lists messages inside the entity's linked ChatGroup (auto-creating if missing when entityInfo is given).
     */
    static async getEntityChatMessages(params) {
        let group = await db.chatGroup.findFirst({
            where: { tenantId: params.tenantId, category: params.category, sourceEntityId: params.sourceEntityId },
            include: { members: true },
        });
        if (!group && params.entityName) {
            const created = await this.ensureEntityChatGroup({
                tenantId: params.tenantId,
                category: params.category,
                sourceEntityId: params.sourceEntityId,
                name: params.entityName,
                description: params.entityDescription,
                ownerUserId: params.ownerUserId,
                memberUserIds: params.memberUserIds,
            });
            group = created?.group || null;
        }
        if (!group) {
            return { groupId: null, threadId: null, messages: [] };
        }
        const threadId = this.formatThreadId(group.id);
        const messages = await db.chatMessage.findMany({
            where: {
                tenantId: params.tenantId,
                threadId,
                isDeletedForEveryone: false,
            },
            orderBy: { createdAt: "asc" },
            take: params.limit || 200,
        });
        return { groupId: group.id, threadId, messages };
    }
}
exports.EntityChatBridgeService = EntityChatBridgeService;
