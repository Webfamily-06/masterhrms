import { create } from 'zustand';

export type FloatingNoticeTone = 'success' | 'info' | 'warning' | 'danger';

export interface FloatingNoticePayload {
  id?: string;
  title: string;
  message?: string;
  tone?: FloatingNoticeTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface FloatingNoticeItem extends FloatingNoticePayload {
  id: string;
  tone: FloatingNoticeTone;
  durationMs: number;
}

interface FloatingDockState {
  notice: FloatingNoticeItem | null;
  showNotice: (payload: FloatingNoticePayload) => void;
  dismissNotice: (id?: string) => void;
}

let autoDismissTimer: ReturnType<typeof setTimeout> | null = null;

export const useFloatingDockStore = create<FloatingDockState>((set, get) => ({
  notice: null,
  showNotice: (payload) => {
    if (autoDismissTimer) {
      clearTimeout(autoDismissTimer);
      autoDismissTimer = null;
    }
    const id = payload.id || `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const durationMs = payload.durationMs ?? (payload.actionLabel ? 4600 : 3400);
    const next: FloatingNoticeItem = {
      ...payload,
      id,
      tone: payload.tone ?? 'info',
      durationMs,
    };
    set({ notice: next });
    if (durationMs > 0) {
      autoDismissTimer = setTimeout(() => {
        if (get().notice?.id === id) {
          set({ notice: null });
        }
      }, durationMs);
    }
  },
  dismissNotice: (id) => {
    if (autoDismissTimer) {
      clearTimeout(autoDismissTimer);
      autoDismissTimer = null;
    }
    set((s) => (!id || s.notice?.id === id ? { notice: null } : s));
  },
}));

/**
 * Non-blocking contextual status pill helper — replaces freezing center Alert.alert popups
 * and tab-covering snackbar toasts with a frosted Liquid Glass pill floating cleanly
 * inside the bottom 60% thumb arc right above the 4-tab bar.
 */
export function showFloatingNotice(payload: FloatingNoticePayload): void {
  useFloatingDockStore.getState().showNotice(payload);
}
