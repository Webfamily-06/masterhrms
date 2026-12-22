import type { AppSymbolName } from '@/components/ui/app-symbol';
import type { WorkspaceMode } from '@/store/app-store';
import type { PeekPrimaryTabName } from '@/store/peek-gesture-store';

export type TabRouteName =
  | 'home'
  | 'attendance'
  | 'pay'
  | 'copilot'
  | 'profile'
  | 'requests'
  | 'apps'
  | 'saved'
  | 'search';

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
 * Phase 3 Sunlit iOS 26 Liquid Glass 5-tab capsule architecture
 * (Home, Time, Pay, Copilot, More) powering all 8 unified tab bar gestures.
 * Legacy routes (requests, apps, search, saved) remain registered with href: null
 * so zero existing deep links break.
 */
export const EMPLOYEE_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Home', symbol: 'house' },
  { name: 'attendance', href: '/(tabs)/attendance', label: 'Time', symbol: 'clock' },
  { name: 'pay', href: '/(tabs)/pay', label: 'Pay', symbol: 'creditcard' },
  { name: 'copilot', href: '/(tabs)/copilot', label: 'Copilot', symbol: 'sparkles' },
  { name: 'profile', href: '/(tabs)/profile', label: 'More', symbol: 'ellipsis.circle' },
] as const;

export const HR_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Home', symbol: 'house' },
  { name: 'attendance', href: '/(tabs)/attendance', label: 'Time', symbol: 'clock' },
  { name: 'pay', href: '/(tabs)/pay', label: 'Pay', symbol: 'creditcard' },
  { name: 'copilot', href: '/(tabs)/copilot', label: 'Copilot', symbol: 'sparkles' },
  { name: 'profile', href: '/(tabs)/profile', label: 'More', symbol: 'ellipsis.circle' },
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
