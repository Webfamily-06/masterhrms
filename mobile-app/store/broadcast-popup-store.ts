import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { hrmsApi, type PlatformBroadcastItem } from '@/services/hrms-api';

const DISMISSED_KEY = 'hrms_mobile_dismissed_broadcast_popups_v3';
const LEGACY_DISMISSED_KEY = 'hrms_mobile_dismissed_legacy_broadcasts_v1';

interface BroadcastPopupState {
  hydrated: boolean;
  activePopup: PlatformBroadcastItem | null;
  queue: PlatformBroadcastItem[];
  dismissedKeys: string[];
  dismissedLegacyIds: string[];
  hydrate: () => Promise<void>;
  openPopup: (item: PlatformBroadcastItem) => void;
  enqueuePopups: (items: PlatformBroadcastItem[]) => PlatformBroadcastItem | null;
  closePopup: (markDismissed?: boolean) => Promise<void>;
  clearActivePopupOnUnmount: () => void;
  acknowledgePopup: () => Promise<void>;
  dismissLegacyId: (id: string) => Promise<void>;
  isLegacyDismissed: (id: string) => boolean;
  isDismissed: (item: PlatformBroadcastItem) => boolean;
}

/**
 * GAP-M004: Key dismissed/acknowledged popups by stable `${item.id}:${item.contentVersion ?? 1}`
 * (NEVER volatile global updated-at timestamps, which previously re-popped alerts whenever another
 * user read/acknowledged the campaign!).
 */
export function buildBroadcastDismissKey(item: Pick<PlatformBroadcastItem, 'id' | 'contentVersion'>): string {
  const version = typeof item.contentVersion === 'number' && Number.isFinite(item.contentVersion)
    ? item.contentVersion
    : 1;
  return `${item.id}:${version}`;
}

export const useBroadcastPopupStore = create<BroadcastPopupState>((set, get) => ({
  hydrated: false,
  activePopup: null,
  queue: [],
  dismissedKeys: [],
  dismissedLegacyIds: [],

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const [raw, rawLegacy] = await Promise.all([
        AsyncStorage.getItem(DISMISSED_KEY),
        AsyncStorage.getItem(LEGACY_DISMISSED_KEY),
      ]);
      const parsed = raw ? JSON.parse(raw) : [];
      const parsedLegacy = rawLegacy ? JSON.parse(rawLegacy) : [];
      const list = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
      const legacyList = Array.isArray(parsedLegacy)
        ? parsedLegacy.filter((x): x is string => typeof x === 'string')
        : [];
      set({ dismissedKeys: list, dismissedLegacyIds: legacyList, hydrated: true });
    } catch {
      set({ dismissedKeys: [], dismissedLegacyIds: [], hydrated: true });
    }
  },

  openPopup: (item) => {
    set({ activePopup: item });
  },

  enqueuePopups: (items) => {
    const dismissed = get().dismissedKeys;
    const legacyDismissed = get().dismissedLegacyIds;
    const eligible = items.filter(
      (it) =>
        !it.dismissedAt &&
        !dismissed.includes(buildBroadcastDismissKey(it)) &&
        !dismissed.includes(it.id) &&
        !legacyDismissed.includes(it.id)
    );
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

  clearActivePopupOnUnmount: () => {
    const current = get().activePopup;
    if (!current) return;
    const nextQueue = get().queue;
    const [nextHead, ...remaining] = nextQueue;
    set({ activePopup: nextHead || null, queue: remaining });
  },

  closePopup: async (markDismissed = true) => {
    const current = get().activePopup;
    const nextQueue = get().queue;
    const [nextHead, ...remaining] = nextQueue;
    set({ activePopup: nextHead || null, queue: remaining });

    if (!markDismissed || !current) return;
    // Server-side dismissal sync (best-effort)
    void hrmsApi.dismissPlatformNotification(current.id).catch(() => {});

    const versionedKey = buildBroadcastDismissKey(current);
    const prev = get().dismissedKeys;
    const nextSet = new Set(prev);
    nextSet.add(versionedKey);
    nextSet.add(current.id);
    const next = Array.from(nextSet).slice(-150);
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

    const versionedKey = buildBroadcastDismissKey(current);
    const prev = get().dismissedKeys;
    const nextSet = new Set(prev);
    nextSet.add(versionedKey);
    nextSet.add(current.id);
    const next = Array.from(nextSet).slice(-150);
    set({ dismissedKeys: next });
    try {
      await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  dismissLegacyId: async (id) => {
    const cleanId = String(id || '').replace(/^broadcast:/, '').trim();
    if (!cleanId) return;
    const prev = get().dismissedLegacyIds;
    if (prev.includes(cleanId)) return;
    const next = [...prev, cleanId].slice(-150);
    set({ dismissedLegacyIds: next });
    try {
      await AsyncStorage.setItem(LEGACY_DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  isLegacyDismissed: (id) => {
    const cleanId = String(id || '').replace(/^broadcast:/, '').trim();
    return get().dismissedLegacyIds.includes(cleanId);
  },

  isDismissed: (item) => {
    const keys = get().dismissedKeys;
    const legacy = get().dismissedLegacyIds;
    return (
      keys.includes(buildBroadcastDismissKey(item)) ||
      keys.includes(item.id) ||
      legacy.includes(item.id)
    );
  },
}));
