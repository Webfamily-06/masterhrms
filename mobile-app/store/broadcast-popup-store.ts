import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { hrmsApi, type PlatformBroadcastItem } from '@/services/hrms-api';

const DISMISSED_KEY = 'hrms_mobile_dismissed_broadcast_popups_v2';

interface BroadcastPopupState {
  hydrated: boolean;
  activePopup: PlatformBroadcastItem | null;
  queue: PlatformBroadcastItem[];
  dismissedKeys: string[];
  hydrate: () => Promise<void>;
  openPopup: (item: PlatformBroadcastItem) => void;
  enqueuePopups: (items: PlatformBroadcastItem[]) => PlatformBroadcastItem | null;
  closePopup: (markDismissed?: boolean) => Promise<void>;
  acknowledgePopup: () => Promise<void>;
  isDismissed: (item: PlatformBroadcastItem) => boolean;
}

function keyFor(item: PlatformBroadcastItem): string {
  return `${item.id}:${item.updatedAt || ''}`;
}

export const useBroadcastPopupStore = create<BroadcastPopupState>((set, get) => ({
  hydrated: false,
  activePopup: null,
  queue: [],
  dismissedKeys: [],

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(DISMISSED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
      set({ dismissedKeys: list, hydrated: true });
    } catch {
      set({ dismissedKeys: [], hydrated: true });
    }
  },

  openPopup: (item) => {
    set({ activePopup: item });
  },

  enqueuePopups: (items) => {
    const dismissed = get().dismissedKeys;
    const eligible = items.filter((it) => !dismissed.includes(keyFor(it)) && !dismissed.includes(it.id));
    if (eligible.length === 0) return null;
    const current = get().activePopup;
    if (current) {
      const rest = eligible.filter((it) => it.id !== current.id);
      set({ queue: rest });
      return null;
    }
    const [head, ...rest] = eligible;
    set({ activePopup: head, queue: rest });
    return head;
  },

  closePopup: async (markDismissed = true) => {
    const current = get().activePopup;
    const nextQueue = get().queue;
    const [nextHead, ...remaining] = nextQueue;
    set({ activePopup: nextHead || null, queue: remaining });

    if (!markDismissed || !current) return;
    // Server-side dismissal sync (best-effort)
    void hrmsApi.dismissPlatformNotification(current.id).catch(() => {});

    const k = keyFor(current);
    const prev = get().dismissedKeys;
    if (prev.includes(k)) return;
    const next = [...prev, k].slice(-100);
    set({ dismissedKeys: next });
    try {
      await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  acknowledgePopup: async () => {
    const current = get().activePopup;
    const nextQueue = get().queue;
    const [nextHead, ...remaining] = nextQueue;
    set({ activePopup: nextHead || null, queue: remaining });

    if (!current) return;
    await hrmsApi.acknowledgePlatformNotification(current.id).catch(() => {});

    const k = keyFor(current);
    const prev = get().dismissedKeys;
    if (prev.includes(k)) return;
    const next = [...prev, k].slice(-100);
    set({ dismissedKeys: next });
    try {
      await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  isDismissed: (item) => {
    const keys = get().dismissedKeys;
    return keys.includes(keyFor(item)) || keys.includes(item.id);
  },
}));
