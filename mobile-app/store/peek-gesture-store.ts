import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AppSymbolName } from '@/components/ui/app-symbol';
import { useSpatialSheetStore } from '@/store/spatial-sheet-store';
import {
  isPointInRect,
  type ScreenRect,
} from '@/utils/gesture-tab-engine';
import { triggerPeekTaptic } from '@/utils/peek-taptic';

const STORAGE_KEYS = {
  tabOrder: '@masterhrms:peek_tab_order_v2',
  savedItems: '@masterhrms:peek_saved_items_v1',
  parkedDraft: '@masterhrms:peek_parked_draft_v1',
} as const;

export type PeekPrimaryTabName = 'home' | 'attendance' | 'pay' | 'copilot' | 'profile';

export const DEFAULT_PEEK_TAB_ORDER: readonly PeekPrimaryTabName[] = [
  'home',
  'attendance',
  'pay',
  'copilot',
  'profile',
] as const;

export interface PeekSavedItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  symbol: AppSymbolName;
  route?: string;
  savedAt: number;
}

export interface PeekParkedDraft {
  recipient: string;
  text: string;
  attachments: PeekSavedItem[];
  parkedAt: number;
}

export interface PeekHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  route: string;
  symbol: AppSymbolName;
  visitedAt: number;
}

export interface PeekInboxPreviewItem {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  timeLabel?: string;
  unread: boolean;
  route?: string;
}

export interface PeekDragSession {
  item: PeekSavedItem;
  x: number;
  y: number;
  overSaved: boolean;
  overSplitDrop: boolean;
}

export type PeekMode = 'closed' | 'dragging' | 'peek' | 'split';

const DEFAULT_HISTORY_BY_TAB: Record<PeekPrimaryTabName, PeekHistoryEntry[]> = {
  home: [
    {
      id: 'home-dashboard',
      title: 'Workspace Home',
      subtitle: 'Live shift, KPIs & announcements',
      badge: 'Level 1',
      route: '/(tabs)/home',
      symbol: 'house',
      visitedAt: 1,
    },
    {
      id: 'home-copilot',
      title: 'HR Super Agent',
      subtitle: 'Ask, preview & undo HR actions',
      badge: 'Copilot',
      route: '/(tabs)/copilot',
      symbol: 'sparkles',
      visitedAt: 2,
    },
    {
      id: 'home-calendar',
      title: 'Unified Calendar',
      subtitle: 'Meetings, leaves & bookings',
      badge: 'Schedule',
      route: '/apps/calendar',
      symbol: 'calendar',
      visitedAt: 3,
    },
  ],
  attendance: [
    {
      id: 'time-attendance',
      title: 'Time & Requests',
      subtitle: 'Punch, leaves & team approvals',
      badge: 'Time',
      route: '/(tabs)/attendance',
      symbol: 'clock',
      visitedAt: 1,
    },
    {
      id: 'time-timesheet',
      title: 'Timesheets & Shifts',
      subtitle: 'Logged hours & shift policies',
      badge: 'Recent',
      route: '/ess/timesheet',
      symbol: 'timer',
      visitedAt: 2,
    },
    {
      id: 'time-notifications',
      title: 'Notifications',
      subtitle: 'Alerts, updates & approvals',
      badge: 'Inbox',
      route: '/ess/notifications',
      symbol: 'bell.badge',
      visitedAt: 3,
    },
  ],
  pay: [
    {
      id: 'pay-hub',
      title: 'Pay, FBP & Splits',
      subtitle: 'Payslips, tax, FBP & multi-bank split',
      badge: 'Finance',
      route: '/(tabs)/pay',
      symbol: 'creditcard',
      visitedAt: 1,
    },
    {
      id: 'pay-expenses',
      title: 'Expenses & Loans',
      subtitle: 'Claims & salary advances',
      badge: 'Claims',
      route: '/ess/expenses',
      symbol: 'receipt',
      visitedAt: 2,
    },
  ],
  copilot: [
    {
      id: 'copilot-agent',
      title: 'HR Super Agent',
      subtitle: 'Dry-run actions & 7-day undo ledger',
      badge: 'AI',
      route: '/(tabs)/copilot',
      symbol: 'sparkles',
      visitedAt: 1,
    },
  ],
  profile: [
    {
      id: 'prof-root',
      title: 'More & Settings',
      subtitle: '1:1 notes, LMS, Alumni & preferences',
      badge: 'Hub',
      route: '/(tabs)/profile',
      symbol: 'ellipsis.circle',
      visitedAt: 1,
    },
    {
      id: 'prof-one-on-ones',
      title: '1:1 Coaching Notes',
      subtitle: 'Agendas & interactive action items',
      badge: 'Growth',
      route: '/one-on-ones',
      symbol: 'person.2',
      visitedAt: 2,
    },
    {
      id: 'prof-lms',
      title: 'Learning Plans & Quizzes',
      subtitle: 'Courses, SCORM & certificates',
      badge: 'LMS',
      route: '/learning-plans',
      symbol: 'graduationcap',
      visitedAt: 3,
    },
  ],
};

function sanitizeTabOrder(raw: unknown): PeekPrimaryTabName[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PEEK_TAB_ORDER];
  const valid = new Set<PeekPrimaryTabName>(DEFAULT_PEEK_TAB_ORDER);
  const picked: PeekPrimaryTabName[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && valid.has(item as PeekPrimaryTabName)) {
      const cast = item as PeekPrimaryTabName;
      if (!picked.includes(cast)) picked.push(cast);
    }
  }
  for (const fallback of DEFAULT_PEEK_TAB_ORDER) {
    if (!picked.includes(fallback)) picked.push(fallback);
  }
  return picked;
}

interface PeekGestureState {
  hydrated: boolean;

  // #5 Hold to Reorder
  tabOrder: PeekPrimaryTabName[];
  reorderingTab: PeekPrimaryTabName | null;

  // #1 Drop to Save
  savedItems: PeekSavedItem[];
  savedCatchFlash: boolean;
  savedTabRect: ScreenRect | null;
  splitDropRect: ScreenRect | null;
  dragSession: PeekDragSession | null;

  // #2 Park a Draft
  draftSheetOpen: boolean;
  draftRecipient: string;
  draftText: string;
  draftAttachments: PeekSavedItem[];
  parkedDraft: PeekParkedDraft | null;

  // #3 Scroll Rewind
  homeScrollY: number;
  savedHomeScrollY: number;
  scrollCommand: { targetY: number; seq: number } | null;

  // #4 Next Unread Hop
  unreadItems: PeekInboxPreviewItem[];
  unreadCursor: number;
  focusedUnreadId: string | null;
  unreadHopSeq: number;

  // #6 Tab History Fan
  tabHistory: Record<PeekPrimaryTabName, PeekHistoryEntry[]>;
  historyFanOpen: boolean;
  historyFanTab: PeekPrimaryTabName | null;

  // #7 Pull to Peek & #8 Split-Screen Drop
  peekMode: PeekMode;
  peekPullRatio: number;
  peekPassedDetent: boolean;

  // Actions
  hydratePeekState: () => Promise<void>;
  resetPeekState: () => void;

  // #5 Reorder actions
  setReorderingTab: (tab: PeekPrimaryTabName | null) => void;
  moveTabToSlot: (tab: PeekPrimaryTabName, toSlot: number) => void;
  resetTabOrder: () => void;

  // #1 & #8 Drag & Save actions
  setSavedTabRect: (rect: ScreenRect | null) => void;
  setSplitDropRect: (rect: ScreenRect | null) => void;
  startDragItem: (item: PeekSavedItem, x: number, y: number) => void;
  updateDragPosition: (x: number, y: number) => void;
  finishDragItem: () => 'saved' | 'split-attached' | 'cancelled';
  saveItemDirect: (item: PeekSavedItem) => void;
  removeSavedItem: (id: string) => void;

  // #2 Draft actions
  openDraftComposer: (recipient?: string) => void;
  setDraftRecipient: (recipient: string) => void;
  setDraftText: (text: string) => void;
  attachItemToDraft: (item: PeekSavedItem) => void;
  removeDraftAttachment: (id: string) => void;
  parkCurrentDraft: () => void;
  restoreParkedDraft: () => boolean;
  closeDraftComposer: (discard?: boolean) => void;
  clearSentDraft: () => void;

  // #3 Scroll Rewind actions
  setHomeScrollY: (y: number) => void;
  triggerHomeScrollToggle: () => 'top' | 'rewind' | 'noop';
  rewindHomeScroll: () => void;

  // #4 Unread Hop actions
  setUnreadItems: (items: PeekInboxPreviewItem[]) => void;
  hopToNextUnread: () => PeekInboxPreviewItem | null;
  clearFocusedUnread: () => void;

  // #6 History Fan actions
  recordHistory: (tab: PeekPrimaryTabName, entry: Omit<PeekHistoryEntry, 'visitedAt'>) => void;
  openHistoryFan: (tab: PeekPrimaryTabName) => void;
  closeHistoryFan: () => void;

  // #7 & #8 Peek / Split actions
  startInboxPeek: () => void;
  updateInboxPeek: (pullRatio: number) => void;
  releaseInboxPeek: (pullRatio: number) => 'peek-closed' | 'split';
  openSplitScreenDirect: () => void;
  closePeek: () => void;
}

let savedFlashTimer: ReturnType<typeof setTimeout> | null = null;
let spatialRecessHeld = false;

function syncSpatialRecess(shouldRecess: boolean, progress = 1) {
  const spatial = useSpatialSheetStore.getState();
  if (shouldRecess) {
    if (!spatialRecessHeld) {
      spatialRecessHeld = true;
      spatial.openSheet();
    }
    spatial.setRecessProgress(Math.max(0, Math.min(1, progress)));
  } else if (spatialRecessHeld) {
    spatialRecessHeld = false;
    spatial.closeSheet();
  }
}

export const usePeekGestureStore = create<PeekGestureState>((set, get) => ({
  hydrated: false,

  tabOrder: [...DEFAULT_PEEK_TAB_ORDER],
  reorderingTab: null,

  savedItems: [],
  savedCatchFlash: false,
  savedTabRect: null,
  splitDropRect: null,
  dragSession: null,

  draftSheetOpen: false,
  draftRecipient: 'HR & Team Inbox',
  draftText: '',
  draftAttachments: [],
  parkedDraft: null,

  homeScrollY: 0,
  savedHomeScrollY: 0,
  scrollCommand: null,

  unreadItems: [],
  unreadCursor: -1,
  focusedUnreadId: null,
  unreadHopSeq: 0,

  tabHistory: { ...DEFAULT_HISTORY_BY_TAB },
  historyFanOpen: false,
  historyFanTab: null,

  peekMode: 'closed',
  peekPullRatio: 0,
  peekPassedDetent: false,

  hydratePeekState: async () => {
    if (get().hydrated) return;
    try {
      const [rawOrder, rawSaved, rawDraft] = await AsyncStorage.multiGet([
        STORAGE_KEYS.tabOrder,
        STORAGE_KEYS.savedItems,
        STORAGE_KEYS.parkedDraft,
      ]);
      const parsedOrder = rawOrder[1] ? sanitizeTabOrder(JSON.parse(rawOrder[1])) : [...DEFAULT_PEEK_TAB_ORDER];
      const parsedSaved: PeekSavedItem[] = rawSaved[1] ? JSON.parse(rawSaved[1]) : [];
      const parsedDraft: PeekParkedDraft | null = rawDraft[1] ? JSON.parse(rawDraft[1]) : null;
      set({
        hydrated: true,
        tabOrder: parsedOrder,
        savedItems: Array.isArray(parsedSaved) ? parsedSaved : [],
        parkedDraft: parsedDraft && typeof parsedDraft.text === 'string' ? parsedDraft : null,
      });
    } catch {
      set({ hydrated: true });
    }
  },

  resetPeekState: () => {
    syncSpatialRecess(false);
    set({
      tabOrder: [...DEFAULT_PEEK_TAB_ORDER],
      reorderingTab: null,
      savedItems: [],
      savedCatchFlash: false,
      dragSession: null,
      draftSheetOpen: false,
      draftRecipient: 'HR & Team Inbox',
      draftText: '',
      draftAttachments: [],
      parkedDraft: null,
      homeScrollY: 0,
      savedHomeScrollY: 0,
      scrollCommand: null,
      unreadItems: [],
      unreadCursor: -1,
      focusedUnreadId: null,
      historyFanOpen: false,
      historyFanTab: null,
      peekMode: 'closed',
      peekPullRatio: 0,
      peekPassedDetent: false,
    });
    void AsyncStorage.multiRemove([
      STORAGE_KEYS.tabOrder,
      STORAGE_KEYS.savedItems,
      STORAGE_KEYS.parkedDraft,
    ]).catch(() => {});
  },

  setReorderingTab: (reorderingTab) => set({ reorderingTab }),

  moveTabToSlot: (tab, toSlot) => {
    const current = get().tabOrder;
    const next = current.filter((id) => id !== tab);
    const clamped = Math.max(0, Math.min(next.length, toSlot));
    next.splice(clamped, 0, tab);
    const changed = next.some((id, idx) => id !== current[idx]);
    if (!changed) return;
    triggerPeekTaptic('tick');
    set({ tabOrder: next });
    void AsyncStorage.setItem(STORAGE_KEYS.tabOrder, JSON.stringify(next)).catch(() => {});
  },

  resetTabOrder: () => {
    const next = [...DEFAULT_PEEK_TAB_ORDER];
    set({ tabOrder: next });
    void AsyncStorage.setItem(STORAGE_KEYS.tabOrder, JSON.stringify(next)).catch(() => {});
  },

  setSavedTabRect: (savedTabRect) => set({ savedTabRect }),
  setSplitDropRect: (splitDropRect) => set({ splitDropRect }),

  startDragItem: (item, x, y) => {
    triggerPeekTaptic('tap');
    const state = get();
    set({
      dragSession: {
        item,
        x,
        y,
        overSaved: isPointInRect(x, y, state.savedTabRect, 22),
        overSplitDrop:
          state.peekMode === 'split' && isPointInRect(x, y, state.splitDropRect, 18),
      },
    });
  },

  updateDragPosition: (x, y) => {
    const state = get();
    if (!state.dragSession) return;
    const overSaved = isPointInRect(x, y, state.savedTabRect, 22);
    const overSplitDrop =
      state.peekMode === 'split' && isPointInRect(x, y, state.splitDropRect, 18);
    if (
      (overSaved && !state.dragSession.overSaved) ||
      (overSplitDrop && !state.dragSession.overSplitDrop)
    ) {
      triggerPeekTaptic('tick');
    }
    set({
      dragSession: {
        ...state.dragSession,
        x,
        y,
        overSaved,
        overSplitDrop,
      },
    });
  },

  finishDragItem: () => {
    const state = get();
    const session = state.dragSession;
    if (!session) return 'cancelled';

    if (session.overSplitDrop && state.peekMode === 'split') {
      state.attachItemToDraft(session.item);
      triggerPeekTaptic('catch');
      set({ dragSession: null });
      return 'split-attached';
    }

    if (session.overSaved) {
      state.saveItemDirect(session.item);
      set({ dragSession: null });
      return 'saved';
    }

    set({ dragSession: null });
    return 'cancelled';
  },

  saveItemDirect: (item) => {
    const existing = get().savedItems;
    const nextItem: PeekSavedItem = { ...item, savedAt: Date.now() };
    const next = [nextItem, ...existing.filter((x) => x.id !== item.id)].slice(0, 40);
    triggerPeekTaptic('catch');
    if (savedFlashTimer) clearTimeout(savedFlashTimer);
    set({ savedItems: next, savedCatchFlash: true });
    savedFlashTimer = setTimeout(() => {
      set({ savedCatchFlash: false });
    }, 950);
    void AsyncStorage.setItem(STORAGE_KEYS.savedItems, JSON.stringify(next)).catch(() => {});
  },

  removeSavedItem: (id) => {
    const next = get().savedItems.filter((x) => x.id !== id);
    triggerPeekTaptic('tap');
    set({ savedItems: next });
    void AsyncStorage.setItem(STORAGE_KEYS.savedItems, JSON.stringify(next)).catch(() => {});
  },

  openDraftComposer: (recipient) => {
    triggerPeekTaptic('tap');
    syncSpatialRecess(true, 1);
    set((s) => ({
      draftSheetOpen: true,
      historyFanOpen: false,
      peekMode: s.peekMode === 'split' ? 'split' : 'closed',
      draftRecipient: recipient || s.draftRecipient || 'HR & Team Inbox',
    }));
  },

  setDraftRecipient: (draftRecipient) => set({ draftRecipient }),
  setDraftText: (draftText) => set({ draftText }),

  attachItemToDraft: (item) => {
    set((s) => {
      if (s.draftAttachments.some((a) => a.id === item.id)) return s;
      return { draftAttachments: [item, ...s.draftAttachments].slice(0, 6) };
    });
  },

  removeDraftAttachment: (id) => {
    set((s) => ({
      draftAttachments: s.draftAttachments.filter((a) => a.id !== id),
    }));
  },

  parkCurrentDraft: () => {
    const state = get();
    const trimmed = state.draftText.trim();
    const hasContent = trimmed.length > 0 || state.draftAttachments.length > 0;
    syncSpatialRecess(false);
    if (!hasContent) {
      set({ draftSheetOpen: false });
      return;
    }
    const parked: PeekParkedDraft = {
      recipient: state.draftRecipient || 'HR & Team Inbox',
      text: state.draftText,
      attachments: [...state.draftAttachments],
      parkedAt: Date.now(),
    };
    triggerPeekTaptic('park');
    set({
      parkedDraft: parked,
      draftSheetOpen: false,
    });
    void AsyncStorage.setItem(STORAGE_KEYS.parkedDraft, JSON.stringify(parked)).catch(() => {});
  },

  restoreParkedDraft: () => {
    const parked = get().parkedDraft;
    if (!parked) return false;
    triggerPeekTaptic('tap');
    syncSpatialRecess(true, 1);
    set({
      draftRecipient: parked.recipient,
      draftText: parked.text,
      draftAttachments: parked.attachments,
      parkedDraft: null,
      draftSheetOpen: true,
    });
    void AsyncStorage.removeItem(STORAGE_KEYS.parkedDraft).catch(() => {});
    return true;
  },

  closeDraftComposer: (discard = false) => {
    syncSpatialRecess(false);
    if (discard) {
      set({
        draftSheetOpen: false,
        draftText: '',
        draftAttachments: [],
      });
    } else {
      set({ draftSheetOpen: false });
    }
  },

  clearSentDraft: () => {
    syncSpatialRecess(false);
    set({
      draftSheetOpen: false,
      draftText: '',
      draftAttachments: [],
      parkedDraft: null,
    });
    void AsyncStorage.removeItem(STORAGE_KEYS.parkedDraft).catch(() => {});
  },

  setHomeScrollY: (y) => {
    const clamped = Math.max(0, y);
    const prev = get();
    if (Math.abs(clamped - prev.homeScrollY) < 2) return;
    // If the user manually scrolls back down after a scroll-to-top, clear the saved rewind anchor
    const clearSaved = clamped > 60 && prev.savedHomeScrollY > 0;
    set({
      homeScrollY: clamped,
      savedHomeScrollY: clearSaved ? 0 : prev.savedHomeScrollY,
    });
  },

  triggerHomeScrollToggle: () => {
    const state = get();
    if (state.homeScrollY > 24) {
      const anchor = state.homeScrollY;
      triggerPeekTaptic('tap');
      set({
        savedHomeScrollY: anchor,
        homeScrollY: 0,
        scrollCommand: { targetY: 0, seq: (state.scrollCommand?.seq ?? 0) + 1 },
      });
      return 'top';
    }
    if (state.savedHomeScrollY > 24) {
      const rewindY = state.savedHomeScrollY;
      triggerPeekTaptic('tap');
      set({
        savedHomeScrollY: 0,
        homeScrollY: rewindY,
        scrollCommand: { targetY: rewindY, seq: (state.scrollCommand?.seq ?? 0) + 1 },
      });
      return 'rewind';
    }
    return 'noop';
  },

  rewindHomeScroll: () => {
    const state = get();
    if (state.savedHomeScrollY <= 24) return;
    const targetY = state.savedHomeScrollY;
    triggerPeekTaptic('tap');
    set({
      savedHomeScrollY: 0,
      homeScrollY: targetY,
      scrollCommand: { targetY, seq: (state.scrollCommand?.seq ?? 0) + 1 },
    });
  },

  setUnreadItems: (unreadItems) => set({ unreadItems }),

  hopToNextUnread: () => {
    const state = get();
    const unread = state.unreadItems.filter((item) => item.unread);
    const pool = unread.length > 0 ? unread : state.unreadItems;
    if (pool.length === 0) return null;
    const nextCursor = (state.unreadCursor + 1) % pool.length;
    const target = pool[nextCursor];
    triggerPeekTaptic('tick');
    set({
      unreadCursor: nextCursor,
      focusedUnreadId: target.id,
      unreadHopSeq: state.unreadHopSeq + 1,
    });
    return target;
  },

  clearFocusedUnread: () => set({ focusedUnreadId: null }),

  recordHistory: (tab, entry) => {
    set((s) => {
      const existing = s.tabHistory[tab] || [];
      const nextEntry: PeekHistoryEntry = { ...entry, visitedAt: Date.now() };
      const deduped = [nextEntry, ...existing.filter((e) => e.route !== entry.route)].slice(0, 5);
      return {
        tabHistory: {
          ...s.tabHistory,
          [tab]: deduped,
        },
      };
    });
  },

  openHistoryFan: (tab) => {
    triggerPeekTaptic('tap');
    syncSpatialRecess(true, 1);
    set({
      historyFanOpen: true,
      historyFanTab: tab,
      draftSheetOpen: false,
      peekMode: 'closed',
      peekPullRatio: 0,
      peekPassedDetent: false,
    });
  },

  closeHistoryFan: () => {
    syncSpatialRecess(false);
    set({ historyFanOpen: false, historyFanTab: null });
  },

  startInboxPeek: () => {
    set({
      peekMode: 'dragging',
      peekPullRatio: 0.08,
      peekPassedDetent: false,
      historyFanOpen: false,
      draftSheetOpen: false,
    });
  },

  updateInboxPeek: (pullRatio) => {
    const clamped = Math.max(0, Math.min(0.85, pullRatio));
    const passed = clamped >= 0.45;
    const prev = get();
    if (passed && !prev.peekPassedDetent) {
      triggerPeekTaptic('lock');
    }
    syncSpatialRecess(clamped > 0.05, Math.min(1, clamped * 1.45));
    set({
      peekMode: 'dragging',
      peekPullRatio: clamped,
      peekPassedDetent: passed,
    });
  },

  releaseInboxPeek: (pullRatio) => {
    if (pullRatio >= 0.45) {
      triggerPeekTaptic('lock');
      // In Split-Screen Lock, keep the top screen interactive (un-recessed) so users can drag cards across the divider!
      syncSpatialRecess(false);
      set({
        peekMode: 'split',
        peekPullRatio: 0.5,
        peekPassedDetent: true,
      });
      return 'split';
    }
    triggerPeekTaptic('tap');
    syncSpatialRecess(false);
    set({
      peekMode: 'closed',
      peekPullRatio: 0,
      peekPassedDetent: false,
    });
    return 'peek-closed';
  },

  openSplitScreenDirect: () => {
    triggerPeekTaptic('lock');
    syncSpatialRecess(false);
    set({
      peekMode: 'split',
      peekPullRatio: 0.5,
      peekPassedDetent: true,
      historyFanOpen: false,
      draftSheetOpen: false,
    });
  },

  closePeek: () => {
    triggerPeekTaptic('tap');
    syncSpatialRecess(false);
    set({
      peekMode: 'closed',
      peekPullRatio: 0,
      peekPassedDetent: false,
    });
  },
}));
