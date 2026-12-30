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

export interface FloatingNoticeItem extends FloatingNoticePayload {
  id: string;
  tone: FloatingNoticeTone;
  durationMs: number;
}

interface FloatingDockState {
  notice: FloatingNoticeItem | null;
  queue: FloatingNoticeItem[];
  paused: boolean;
  showNotice: (payload: FloatingNoticePayload) => void;
  dismissNotice: (id?: string) => void;
  pauseAutoDismiss: () => void;
  resumeAutoDismiss: () => void;
  clearAllNotices: () => void;
}

let autoDismissTimer: ReturnType<typeof setTimeout> | null = null;
let remainingMs = 0;
let startedAtMs = 0;

function clearActiveTimer(): void {
  if (autoDismissTimer) {
    clearTimeout(autoDismissTimer);
    autoDismissTimer = null;
  }
}

function scheduleDismiss(id: string, durationMs: number, onExpire: (expiredId: string) => void): void {
  clearActiveTimer();
  remainingMs = durationMs;
  startedAtMs = Date.now();
  if (durationMs <= 0) return;
  autoDismissTimer = setTimeout(() => {
    autoDismissTimer = null;
    remainingMs = 0;
    onExpire(id);
  }, durationMs);
}

export const useFloatingDockStore = create<FloatingDockState>((set, get) => ({
  notice: null,
  queue: [],
  paused: false,
  showNotice: (payload) => {
    const id = payload.id || `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const durationMs = payload.durationMs ?? (payload.actionLabel ? 4600 : 3400);
    const next: FloatingNoticeItem = {
      ...payload,
      id,
      tone: payload.tone ?? 'info',
      durationMs,
    };

    const current = get().notice;
    // If an active Undo/action toast is visible and a plain info/success notice arrives,
    // queue the incoming notice so the user never misses their Undo window.
    if (current && current.actionLabel && !next.actionLabel) {
      set((s) => ({ queue: [...s.queue.slice(-3), next] }));
      return;
    }

    set({ notice: next, paused: false });
    scheduleDismiss(id, durationMs, (expiredId) => {
      get().dismissNotice(expiredId);
    });
  },
  dismissNotice: (id) => {
    const state = get();
    if (id && state.notice?.id !== id) {
      set({ queue: state.queue.filter((item) => item.id !== id) });
      return;
    }
    clearActiveTimer();
    const [nextQueued, ...restQueue] = state.queue;
    if (nextQueued) {
      set({ notice: nextQueued, queue: restQueue, paused: false });
      scheduleDismiss(nextQueued.id, nextQueued.durationMs, (expiredId) => {
        get().dismissNotice(expiredId);
      });
    } else {
      set({ notice: null, paused: false });
    }
  },
  pauseAutoDismiss: () => {
    const state = get();
    if (!state.notice || state.paused || !autoDismissTimer) return;
    const elapsed = Date.now() - startedAtMs;
    remainingMs = Math.max(800, remainingMs - elapsed);
    clearActiveTimer();
    set({ paused: true });
  },
  resumeAutoDismiss: () => {
    const state = get();
    if (!state.notice || !state.paused) return;
    set({ paused: false });
    scheduleDismiss(state.notice.id, remainingMs || 1500, (expiredId) => {
      get().dismissNotice(expiredId);
    });
  },
  clearAllNotices: () => {
    clearActiveTimer();
    remainingMs = 0;
    set({ notice: null, queue: [], paused: false });
  },
}));

/**
 * Non-blocking contextual status pill helper — replaces freezing center Alert.alert popups
 * and tab-covering snackbar toasts with a frosted Liquid Glass pill floating cleanly
 * inside the bottom 60% thumb arc right above the floating tab bar.
 */
export function showFloatingNotice(payload: FloatingNoticePayload): void {
  useFloatingDockStore.getState().showNotice(payload);
}
