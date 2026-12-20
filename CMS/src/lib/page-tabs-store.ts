/**
 * Page Tabs -> Sidebar Menu store.
 *
 * Page-level `<Tabs>` (see components/ui/tabs.tsx) register their triggers here. The workspace /
 * super-admin sidebars render them as a "Page Menu" section and the page's tab list is hidden,
 * so every tab becomes a sidebar menu entry.
 */
import { useSyncExternalStore } from "react";

export interface PageTabItem {
  value: string;
  label: string;
  disabled?: boolean;
}

interface Owner {
  id: string;
  items: Map<string, PageTabItem>;
  active: string | undefined;
  setActive: (value: string) => void;
}

export interface PageTabsSnapshot {
  hostMounted: boolean;
  items: PageTabItem[];
  active: string | undefined;
  ownerId: string | null;
  select: (value: string) => void;
}

const noop = () => {};
const owners = new Map<string, Owner>();
/**
 * Buffer for child `<TabsTrigger>` items whose effects flush before their parent `<Tabs>`
 * registers as an owner (React executes child effects bottom-up before parent effects).
 * Drained deterministically into `Owner.items` once `registerOwner` runs.
 */
const pendingItems = new Map<string, Map<string, PageTabItem>>();
const listeners = new Set<() => void>();
let hostCount = 0;
let pendingUrlTab: string | null = null;
let snapshot: PageTabsSnapshot = {
  hostMounted: false,
  items: [],
  active: undefined,
  ownerId: null,
  select: noop,
};

const SERVER_SNAPSHOT: PageTabsSnapshot = snapshot;

function applyPendingUrlTab() {
  if (!pendingUrlTab) return;
  const first = owners.values().next().value as Owner | undefined;
  if (!first) return;
  if (first.items.has(pendingUrlTab) && first.active !== pendingUrlTab) {
    const target = pendingUrlTab;
    // Defer to microtask so we never call setState during another component's render/effect flush
    queueMicrotask(() => {
      const curr = owners.values().next().value as Owner | undefined;
      if (curr && curr.id === first.id && curr.items.has(target) && curr.active !== target) {
        curr.setActive(target);
      }
    });
  }
}

function rebuild() {
  // First mounted page-level Tabs wins (Map keeps insertion order).
  const first = owners.values().next().value as Owner | undefined;
  snapshot = {
    hostMounted: hostCount > 0,
    items: first ? Array.from(first.items.values()) : [],
    active: first?.active,
    ownerId: first?.id ?? null,
    select: first
      ? (value: string) => {
          pendingUrlTab = null;
          first.setActive(value);
        }
      : noop,
  };
  listeners.forEach((l) => l());
  applyPendingUrlTab();
}

export const pageTabsStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => snapshot,
  getServerSnapshot: () => SERVER_SNAPSHOT,

  mountHost() {
    hostCount += 1;
    rebuild();
    return () => {
      hostCount = Math.max(0, hostCount - 1);
      rebuild();
    };
  },

  registerOwner(id: string, setActive: (value: string) => void, initialActive?: string) {
    const buffered = pendingItems.get(id);
    const items = buffered ? new Map<string, PageTabItem>(buffered) : new Map<string, PageTabItem>();
    if (buffered) {
      pendingItems.delete(id);
    }
    owners.set(id, { id, items, active: initialActive, setActive });
    rebuild();
    return () => {
      owners.delete(id);
      pendingItems.delete(id);
      rebuild();
    };
  },

  updateOwner(id: string, patch: { active?: string; setActive?: (value: string) => void }) {
    const o = owners.get(id);
    if (!o) return;
    let changed = false;
    if ("active" in patch && patch.active !== o.active) {
      o.active = patch.active;
      changed = true;
    }
    if (patch.setActive && patch.setActive !== o.setActive) {
      o.setActive = patch.setActive;
      changed = true;
    }
    if (changed) rebuild();
  },

  upsertItem(ownerId: string, item: PageTabItem) {
    const o = owners.get(ownerId);
    if (!o) {
      let bucket = pendingItems.get(ownerId);
      if (!bucket) {
        bucket = new Map<string, PageTabItem>();
        pendingItems.set(ownerId, bucket);
      }
      const prevPending = bucket.get(item.value);
      if (prevPending && prevPending.label === item.label && prevPending.disabled === item.disabled) {
        return;
      }
      bucket.set(item.value, item);
      return;
    }
    const prev = o.items.get(item.value);
    if (prev && prev.label === item.label && prev.disabled === item.disabled) return;
    o.items.set(item.value, item);
    rebuild();
  },

  removeItem(ownerId: string, value: string) {
    const o = owners.get(ownerId);
    if (!o) {
      const bucket = pendingItems.get(ownerId);
      if (bucket) {
        bucket.delete(value);
        if (bucket.size === 0) pendingItems.delete(ownerId);
      }
      return;
    }
    if (o.items.delete(value)) rebuild();
  },

  setUrlTab(tab: string | null) {
    pendingUrlTab = tab || null;
    applyPendingUrlTab();
  },

  /** Resets all store state (intended for unit test isolation). */
  reset() {
    owners.clear();
    pendingItems.clear();
    hostCount = 0;
    pendingUrlTab = null;
    rebuild();
  },
};

export function usePageTabs(): PageTabsSnapshot {
  return useSyncExternalStore(
    pageTabsStore.subscribe,
    pageTabsStore.getSnapshot,
    pageTabsStore.getServerSnapshot,
  );
}

/** Cheap selector: true once a sidebar host is mounted (used to hide in-page tab lists). */
export function usePageTabsHostMounted(): boolean {
  return useSyncExternalStore(
    pageTabsStore.subscribe,
    () => pageTabsStore.getSnapshot().hostMounted,
    () => false,
  );
}
