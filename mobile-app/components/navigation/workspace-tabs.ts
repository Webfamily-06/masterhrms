import type { AppSymbolName } from '@/components/ui/app-symbol';
import type { WorkspaceMode } from '@/store/app-store';

export type TabRouteName = 'home' | 'attendance' | 'requests' | 'apps' | 'profile' | 'search';

export interface WorkspaceTabSpec {
  name: TabRouteName;
  href: `/(tabs)/${TabRouteName}`;
  label: string;
  symbol: AppSymbolName;
}

export const SEARCH_TAB_SPEC: WorkspaceTabSpec = {
  name: 'search',
  href: '/(tabs)/search',
  label: 'Search',
  symbol: 'magnifyingglass',
} as const;

export const EMPLOYEE_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Home', symbol: 'house' },
  { name: 'attendance', href: '/(tabs)/attendance', label: 'Attendance', symbol: 'clock' },
  { name: 'requests', href: '/(tabs)/requests', label: 'Requests', symbol: 'tray' },
  { name: 'apps', href: '/(tabs)/apps', label: 'Explore', symbol: 'square.grid.2x2' },
  { name: 'profile', href: '/(tabs)/profile', label: 'Profile', symbol: 'person' },
] as const;

export const HR_TABS: readonly WorkspaceTabSpec[] = [
  { name: 'home', href: '/(tabs)/home', label: 'Dashboard', symbol: 'chart.bar' },
  { name: 'requests', href: '/(tabs)/requests', label: 'Approvals', symbol: 'checkmark.circle' },
  { name: 'attendance', href: '/(tabs)/attendance', label: 'People', symbol: 'person.2' },
  { name: 'apps', href: '/(tabs)/apps', label: 'Modules', symbol: 'square.grid.2x2' },
  { name: 'profile', href: '/(tabs)/profile', label: 'Profile', symbol: 'person' },
] as const;

export function getTabsForWorkspaceMode(mode: WorkspaceMode, canAccessHr: boolean): readonly WorkspaceTabSpec[] {
  return mode === 'hr' && canAccessHr ? HR_TABS : EMPLOYEE_TABS;
}
