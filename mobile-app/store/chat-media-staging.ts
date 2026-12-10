import { create } from 'zustand';
import type { ChatAttachment } from '@/types/chat';

export interface StagedChatFile {
  id: string;
  uri: string;
  name: string;
  type: string;
  size?: number;
  durationSec?: number;
  file?: File | Blob;
}

export interface ChatMediaPreviewSession {
  threadId: string;
  files: StagedChatFile[];
  initialIndex: number;
  caption: string;
  onSyncDraft: (nextCaption: string, nextFiles: StagedChatFile[]) => void;
  onConfirmSend: (caption: string, uploaded: ChatAttachment[]) => void;
}

interface ChatMediaStagingState {
  session: ChatMediaPreviewSession | null;
  openPreview: (session: ChatMediaPreviewSession) => void;
  updateFiles: (files: StagedChatFile[]) => void;
  updateCaption: (caption: string) => void;
  clearPreview: () => void;
}

export const useChatMediaStagingStore = create<ChatMediaStagingState>((set) => ({
  session: null,
  openPreview: (session) => set({ session }),
  updateFiles: (files) =>
    set((state) => (state.session ? { session: { ...state.session, files } } : state)),
  updateCaption: (caption) =>
    set((state) => (state.session ? { session: { ...state.session, caption } } : state)),
  clearPreview: () => set({ session: null }),
}));
