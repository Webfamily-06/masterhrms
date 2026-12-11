import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { apiRequest } from '@/services/api';
import { useAppStore } from '@/store/app-store';

export const BUG_REPORT_CATEGORIES = [
  { id: 'login', label: 'Login & Auth' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'leave', label: 'Leave' },
  { id: 'payroll', label: 'Payroll' },
  { id: 'chat', label: 'Chat' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'documents', label: 'Documents' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'performance', label: 'Performance' },
  { id: 'other', label: 'Other' },
] as const;

export type BugReportCategory = (typeof BUG_REPORT_CATEGORIES)[number]['id'];
export type BugReportSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface SafeBugDiagnostics {
  deviceModel: string;
  appVersion: string;
  platform: 'android' | 'ios' | 'web';
  osVersion: string;
  networkStatus: string;
  screenRoute: string;
}

/**
 * Collects safe, non-sensitive diagnostic telemetry only.
 * NEVER includes access tokens, passwords, payroll values, or private PII.
 */
export function collectSafeDiagnostics(screenRoute = '/'): SafeBugDiagnostics {
  const isOnline = useAppStore.getState().isOnline;
  const platform: 'android' | 'ios' | 'web' =
    Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';

  return {
    deviceModel: Constants.deviceName || (platform === 'web' ? 'Web Browser' : `${platform.toUpperCase()} Device`),
    appVersion: Constants.expoConfig?.version || '2.0.6',
    platform,
    osVersion: `${Platform.OS} ${String(Platform.Version || '')}`.trim(),
    networkStatus: isOnline ? 'online' : 'offline',
    screenRoute,
  };
}

export async function submitBugReport(payload: {
  title: string;
  description: string;
  category: BugReportCategory;
  severity: BugReportSeverity;
  affectedModule?: string;
  screenshotUrl?: string | null;
  diagnostics: SafeBugDiagnostics;
}): Promise<{ id: string; referenceId: string; status: string; createdAt: string }> {
  const res = await apiRequest<{
    data?: { id: string; referenceId: string; status: string; createdAt: string };
  }>('/api/v1/common/bug-reports', {
    method: 'POST',
    body: payload,
  });
  const data = res?.data;
  if (!data?.referenceId) {
    throw new Error('Server did not return a bug reference ID.');
  }
  return data;
}
