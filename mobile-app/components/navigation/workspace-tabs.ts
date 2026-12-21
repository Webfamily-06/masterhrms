import type { AppSymbolName } from '@/components/ui/app-symbol';
import type { WorkspaceMode } from '@/store/app-store';
import type { PeekPrimaryTabName } from '@/store/peek-gesture-store';

export type TabRouteName = 'home' | 'attendance' | 'requests' | 'apps' | 'profile' | 'saved' | 'search';

export interface WorkspaceTabSpec {
  name: PeekPrimaryTabName;
  href: `/(tabs)/${PeekPrimaryTabName}`;
  label: string;
  symbol: AppSymbolName;
}

export const SEARCH_TAB_SPEC = {
  name: 'search' as const,
  href: '/(tabs)/search' as const,
  label: 'Search',
  symbol: 'magnifyingglass' as AppSymbolName,
};

/**
 * Sunlit iOS 26 Liquid Glass PEEK 5-tab capsule architecture
 * (Home, Explore, Inbox, Profile, Saved) powering all 8 unified tab bar gestures.
 * Shift/Attendance & Search remain 1-tap reachable via Home, Explore, and Quick Actions.
 */
export const EMPLOYEE_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Home', symbol: 'house' },
  { name: 'apps', href: '/(tabs)/apps', label: 'Explore', symbol: 'safari' },
  { name: 'requests', href: '/(tabs)/requests', label: 'Inbox', symbol: 'tray' },
  { name: 'profile', href: '/(tabs)/profile', label: 'Profile', symbol: 'person' },
  { name: 'saved', href: '/(tabs)/saved', label: 'Saved', symbol: 'bookmark' },
] as const;

export const HR_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Home', symbol: 'house' },
  { name: 'apps', href: '/(tabs)/apps', label: 'Explore', symbol: 'safari' },
  { name: 'requests', href: '/(tabs)/requests', label: 'Inbox', symbol: 'tray' },
  { name: 'profile', href: '/(tabs)/profile', label: 'Profile', symbol: 'person' },
  { name: 'saved', href: '/(tabs)/saved', label: 'Saved', symbol: 'bookmark' },
] as const;

export function getTabsForWorkspaceMode(mode: WorkspaceMode, canAccessHr: boolean): readonly WorkspaceTabSpec[] {
  return mode === 'hr' && canAccessHr ? HR_TABS : EMPLOYEE_TABS;
}

/**
 * Applies user's persisted #5 Hold-to-Reorder custom slot arrangement cleanly.
 */
export function orderTabsByCustomOrder(
  tabs: readonly WorkspaceTabSpec[],
  customOrder: readonly PeekPrimaryTabName[]
): WorkspaceTabSpec[] {
  const byName = new Map(tabs.map((t) => [t.name, t]));
  const ordered: WorkspaceTabSpec[] = [];
  for (const name of customOrder) {
    const tab = byName.get(name);
    if (tab) ordered.push(tab);
  }
  for (const tab of tabs) {
    if (!ordered.some((o) => o.name === tab.name)) ordered.push(tab);
  }
  return ordered;
}
