import { create } from 'zustand';
import type { ChatAttachment, ChatReactionGroup } from '@/types/chat';

export interface ChatViewerItem {
  key: string;
  messageId: string;
  attachmentIndex: number;
  attachment: ChatAttachment;
  senderName: string;
  senderAvatar?: string | null;
  createdAt: string;
  mine: boolean;
  canDeleteEveryone: boolean;
  reactions: ChatReactionGroup[];
}

export interface OpenChatViewerPayload {
  threadId: string;
  items: ChatViewerItem[];
  initialIndex: number;
  onToggleReaction?: (messageId: string, emoji: string) => Promise<ChatReactionGroup[] | null>;
  onDeleteAttachment?: (
    messageId: string,
    attachmentIndex: number,
    scope: 'me' | 'everyone'
  ) => Promise<boolean>;
}

interface ChatViewerState {
  threadId: string;
  items: ChatViewerItem[];
  initialIndex: number;
  onToggleReaction?: (messageId: string, emoji: string) => Promise<ChatReactionGroup[] | null>;
  onDeleteAttachment?: (
    messageId: string,
    attachmentIndex: number,
    scope: 'me' | 'everyone'
  ) => Promise<boolean>;
  openGallery: (payload: OpenChatViewerPayload) => void;
  updateMessageReactions: (messageId: string, reactions: ChatReactionGroup[]) => void;
  removeItem: (messageId: string, attachmentIndex: number) => void;
  clear: () => void;
}

export const useChatViewerStore = create<ChatViewerState>((set) => ({
  threadId: '',
  items: [],
  initialIndex: 0,
  onToggleReaction: undefined,
  onDeleteAttachment: undefined,

  openGallery: (payload) =>
    set({
      threadId: payload.threadId,
      items: payload.items,
      initialIndex: Math.max(0, Math.min(payload.initialIndex, Math.max(0, payload.items.length - 1))),
      onToggleReaction: payload.onToggleReaction,
      onDeleteAttachment: payload.onDeleteAttachment,
    }),

  updateMessageReactions: (messageId, reactions) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.messageId === messageId ? { ...it, reactions } : it
      ),
    })),

  removeItem: (messageId, attachmentIndex) =>
    set((state) => {
      const next = state.items.filter(
        (it) => !(it.messageId === messageId && it.attachmentIndex === attachmentIndex)
      );
      return {
        items: next,
        initialIndex: Math.min(state.initialIndex, Math.max(0, next.length - 1)),
      };
    }),

  clear: () =>
    set({
      threadId: '',
      items: [],
      initialIndex: 0,
      onToggleReaction: undefined,
      onDeleteAttachment: undefined,
    }),
}));
