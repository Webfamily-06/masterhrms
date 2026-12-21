/**
 * GestureTabEngine — Zero-dependency 60fps pointer state machine for the
 * 8 PEEK Tab Bar Gestures (Sunlit White iOS 26 Liquid Glass).
 *
 * Pure TypeScript module with zero React Native runtime dependencies so it can be
 * shared across mobile UI, web builds, and Node unit tests directly.
 */

export type PeekDropTargetKind = 'saved-tab' | 'split-draft';

export type GestureTabEvent =
  | { type: 'SAVE_IN_PLACE'; itemId: string; activeTabPreserved: number }
  | { type: 'ATTACH_TO_SPLIT_DRAFT'; itemId: string }
  | { type: 'SWITCH_TAB'; active: number; restoreDraft: boolean }
  | { type: 'SCROLL_TOP'; canRewindTo: number }
  | { type: 'SCROLL_REWIND'; y: number }
  | { type: 'JUMP_UNREAD'; rowIndex: number }
  | { type: 'OPEN_HISTORY_FAN'; tabId: number }
  | { type: 'LOCK_SPLIT_VIEW'; topTab: number; bottomTab: number }
  | { type: 'DISMISS_PEEK' }
  | { type: 'DRAFT_PARKED'; badge: 'pen'; text: string }
  | { type: 'DRAFT_RESTORED'; text: string }
  | { type: 'TABS_REORDERED'; order: number[] };

export interface GestureTabEngineOptions {
  /** Pull-up ratio threshold: < peekRatio = Peek snap shut, >= peekRatio = Lock Split View. */
  peekRatio?: number;
  /** Pull-up ratio on the currently active tab to open the 3D Tab History Fan. */
  historyPullRatio?: number;
  /** Long-press hold duration in ms to lift a tab for Hold-to-Reorder. */
  holdMs?: number;
  /** Minimum scrollY in px before retapping active Home triggers Scroll Rewind. */
  scrollTopThreshold?: number;
  /** Initial slot ordering of the 5 tab IDs (0=Home, 1=Explore, 2=Inbox, 3=Profile, 4=Saved). */
  order?: number[];
  /** Inbox tab index (defaults to 2). */
  inboxTabId?: number;
  /** Home tab index (defaults to 0). */
  homeTabId?: number;
  onChange?: (event: GestureTabEvent) => void;
}

/** 2nd-order Hooke's law blown-crystal glass lozenge spring parameters from PEEK spec. */
export const PEEK_LENS_SPRING = {
  stiffness: 360,
  damping: 25,
  mass: 1,
} as const;

/**
 * Computes blown-crystal velocity squash-and-stretch factors matching the PEEK lens physics:
 * stretch = 1 + min(|v| * 0.00055, 0.24), sy = 1 / sqrt(stretch).
 */
export function computeLensSquashStretch(velocityPxPerSec: number): {
  scaleX: number;
  scaleY: number;
} {
  const speed = Math.abs(Number.isFinite(velocityPxPerSec) ? velocityPxPerSec : 0);
  const scaleX = 1 + Math.min(speed * 0.00055, 0.24);
  const scaleY = 1 / Math.sqrt(scaleX);
  return { scaleX, scaleY };
}

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function isPointInRect(
  px: number,
  py: number,
  rect: ScreenRect | null | undefined,
  padding = 0
): boolean {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return (
    px >= rect.x - padding &&
    px <= rect.x + rect.width + padding &&
    py >= rect.y - padding &&
    py <= rect.y + rect.height + padding
  );
}

export class GestureTabEngine {
  readonly peekRatio: number;
  readonly historyPullRatio: number;
  readonly holdMs: number;
  readonly scrollTopThreshold: number;
  readonly homeTabId: number;
  readonly inboxTabId: number;

  order: number[];
  active: number;
  savedScrollY: number;
  scrollY: number;
  splitLocked: boolean;
  parkedDraft: string | null;
  unreadCursor: number;
  onChange: (event: GestureTabEvent) => void;

  constructor(opts: GestureTabEngineOptions = {}) {
    this.peekRatio = opts.peekRatio ?? 0.45;
    this.historyPullRatio = opts.historyPullRatio ?? 0.14;
    this.holdMs = opts.holdMs ?? 320;
    this.scrollTopThreshold = opts.scrollTopThreshold ?? 24;
    this.homeTabId = opts.homeTabId ?? 0;
    this.inboxTabId = opts.inboxTabId ?? 2;
    this.order = opts.order ? [...opts.order] : [0, 1, 2, 3, 4];
    this.active = this.homeTabId;
    this.savedScrollY = 0;
    this.scrollY = 0;
    this.splitLocked = false;
    this.parkedDraft = null;
    this.unreadCursor = -1;
    this.onChange = opts.onChange ?? (() => {});
  }

  /** #1 Drop-to-Save & #8 Cross-Divider Drop hit test */
  dropItemOnTarget(itemId: string, targetKind: PeekDropTargetKind): boolean {
    if (targetKind === 'saved-tab') {
      this.onChange({
        type: 'SAVE_IN_PLACE',
        itemId,
        activeTabPreserved: this.active,
      });
      return true;
    }
    if (targetKind === 'split-draft' && this.splitLocked) {
      this.onChange({ type: 'ATTACH_TO_SPLIT_DRAFT', itemId });
      return true;
    }
    return false;
  }

  /** #3 Scroll Rewind, #4 Next Unread Hop & #2 Parked Draft Restore on Tab Tap */
  tapTab(tabId: number, unreadRows: readonly number[] = []): void {
    if (tabId !== this.active) {
      this.active = tabId;
      const shouldRestore = tabId === this.inboxTabId && Boolean(this.parkedDraft);
      this.onChange({
        type: 'SWITCH_TAB',
        active: tabId,
        restoreDraft: shouldRestore,
      });
      if (shouldRestore && this.parkedDraft !== null) {
        const text = this.parkedDraft;
        this.parkedDraft = null;
        this.onChange({ type: 'DRAFT_RESTORED', text });
      }
      return;
    }

    if (tabId === this.homeTabId) {
      if (this.scrollY > this.scrollTopThreshold) {
        this.savedScrollY = this.scrollY;
        this.scrollY = 0;
        this.onChange({ type: 'SCROLL_TOP', canRewindTo: this.savedScrollY });
      } else if (this.savedScrollY > this.scrollTopThreshold) {
        this.scrollY = this.savedScrollY;
        this.savedScrollY = 0;
        this.onChange({ type: 'SCROLL_REWIND', y: this.scrollY });
      }
      return;
    }

    if (tabId === this.inboxTabId) {
      if (this.parkedDraft !== null) {
        const text = this.parkedDraft;
        this.parkedDraft = null;
        this.onChange({ type: 'DRAFT_RESTORED', text });
        return;
      }
      if (unreadRows.length > 0) {
        this.unreadCursor = (this.unreadCursor + 1) % unreadRows.length;
        this.onChange({
          type: 'JUMP_UNREAD',
          rowIndex: unreadRows[this.unreadCursor],
        });
      }
    }
  }

  /** #6 Tab History Fan, #7 Pull to Peek (<45%) & #8 Split-Screen Lock (>=45%) */
  releaseVerticalPull(
    tabId: number,
    dyRatio: number
  ): 'history' | 'split' | 'peek-closed' {
    if (tabId === this.active && dyRatio > this.historyPullRatio) {
      this.onChange({ type: 'OPEN_HISTORY_FAN', tabId });
      return 'history';
    }
    if (dyRatio >= this.peekRatio) {
      this.splitLocked = true;
      this.onChange({
        type: 'LOCK_SPLIT_VIEW',
        topTab: this.active,
        bottomTab: tabId,
      });
      return 'split';
    }
    this.splitLocked = false;
    this.onChange({ type: 'DISMISS_PEEK' });
    return 'peek-closed';
  }

  /** #2 Park Draft into Inbox Tab */
  parkDraft(text: string): void {
    this.parkedDraft = text;
    this.onChange({ type: 'DRAFT_PARKED', badge: 'pen', text });
  }

  /** #5 Commit Reordered Tab Slot */
  moveTab(tabId: number, toSlot: number): void {
    const next = this.order.filter((id) => id !== tabId);
    const clampedSlot = Math.max(0, Math.min(next.length, toSlot));
    next.splice(clampedSlot, 0, tabId);
    this.order = next;
    this.onChange({ type: 'TABS_REORDERED', order: [...this.order] });
  }
}
