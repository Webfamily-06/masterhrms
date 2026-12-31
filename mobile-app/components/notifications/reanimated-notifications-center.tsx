import React, { useMemo, useState } from 'react';
import { type ColorValue, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Color, Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringDraggableCard,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl } from '@/services/env';
import { hrmsApi, type PlatformBroadcastItem } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { useBroadcastPopupStore } from '@/store/broadcast-popup-store';
import { CallSurfaceTokens, Radius, type ThemePalette } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { resolveCalendarDeepLink } from '@/utils/calendar';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { resolveAuthorizedMobileDeepLink } from '@/utils/notification-deep-link';
import { isHrUser } from '@/utils/roles';

interface UnifiedNotificationCard {
  id: string;
  title: string;
  body: string;
  category: string;
  severity: 'info' | 'warning' | 'critical' | 'maintenance';
  highPriority: boolean;
  createdAt: string;
  read: boolean;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  startsAt?: string;
  endsAt?: string | null;
  dismissible?: boolean;
  isBroadcast?: boolean;
  sourceModule: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  requireAcknowledgement?: boolean;
  acknowledgedAt?: string | null;
}

type CategoryFilterKey =
  | 'all'
  | 'approvals'
  | 'payroll'
  | 'announcements'
  | 'maintenance'
  | 'hr'
  | 'wishes'
  | 'emergency';

const SERVER_SUPPORTED_FILTERS = new Set<CategoryFilterKey>([
  'all',
  'announcements',
  'maintenance',
  'hr',
  'wishes',
  'emergency',
]);

type ChronoBucketKey = 'today' | 'yesterday' | 'this_week' | 'earlier';

interface ContextualAction {
  label: 'Review' | 'Open Run' | 'Approve' | 'Inspect';
  route?: Href;
  openBroadcast?: boolean;
  icon: AppSymbolName;
}

const FILTER_CHIPS: readonly { key: CategoryFilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'hr', label: 'HR' },
  { key: 'wishes', label: 'Wishes' },
  { key: 'emergency', label: 'Emergency' },
];

const CHRONO_SECTIONS: readonly { key: ChronoBucketKey; label: string }[] = [
  { key: 'today', label: 'TODAY' },
  { key: 'yesterday', label: 'YESTERDAY' },
  { key: 'this_week', label: 'THIS WEEK' },
  { key: 'earlier', label: 'EARLIER' },
];

function formatRelativeTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'now';
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr < 8 ? `${diffHr}h ago` : 'today';
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function resolveChronoBucket(iso: string): ChronoBucketKey {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'today';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;
  const ts = dt.getTime();

  if (ts >= startOfToday) return 'today';
  if (ts >= startOfYesterday) return 'yesterday';
  if (ts >= startOfWeek) return 'this_week';
  return 'earlier';
}

function resolveImgUri(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  const base = getApiBaseUrl().replace(/\/+$/, '');
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function matchesCategory(card: UnifiedNotificationCard, filter: CategoryFilterKey): boolean {
  if (filter === 'all') return true;
  const hay = `${card.category} ${card.sourceModule} ${card.title} ${card.body}`.toLowerCase();
  const mod = card.sourceModule.toUpperCase();

  if (filter === 'approvals') {
    return (
      hay.includes('approv') ||
      hay.includes('leave') ||
      hay.includes('request') ||
      hay.includes('claim') ||
      hay.includes('expense') ||
      hay.includes('regulariz') ||
      hay.includes('sign-off') ||
      hay.includes('pending')
    );
  }
  if (filter === 'payroll') {
    return (
      mod === 'PAYROLL' ||
      mod === 'BILLING' ||
      hay.includes('payroll') ||
      hay.includes('payslip') ||
      hay.includes('salary') ||
      hay.includes('disburse') ||
      hay.includes('treasury') ||
      hay.includes('billing') ||
      hay.includes('payout') ||
      hay.includes('tds') ||
      hay.includes('epf') ||
      hay.includes('ewa')
    );
  }
  if (filter === 'announcements') {
    return (
      Boolean(card.isBroadcast) ||
      ['PLATFORM_BROADCAST', 'ANNOUNCEMENT', 'SYSTEM', 'POLICY'].includes(mod) ||
      card.category === 'announcement'
    );
  }
  if (filter === 'maintenance') {
    return mod === 'MAINTENANCE' || card.category === 'maintenance' || card.severity === 'maintenance' || hay.includes('maintenance');
  }
  if (filter === 'hr') {
    return (
      ['HR_ANNOUNCEMENT', 'LEAVE', 'ATTENDANCE', 'PAYROLL', 'POLICY'].includes(mod) ||
      hay.includes('hr') ||
      hay.includes('policy') ||
      hay.includes('leave')
    );
  }
  if (filter === 'wishes') {
    return mod === 'WISHES' || card.category === 'wishes' || hay.includes('birthday') || hay.includes('anniversary');
  }
  if (filter === 'emergency') {
    return (
      ['SECURITY', 'EMERGENCY'].includes(mod) ||
      card.category === 'security' ||
      card.category === 'emergency' ||
      card.severity === 'critical' ||
      card.highPriority
    );
  }
  return true;
}

function resolveContextualAction(
  card: UnifiedNotificationCard,
  canUseHrRoutes: boolean
): ContextualAction {
  const hay = `${card.category} ${card.sourceModule} ${card.title} ${card.body}`.toLowerCase();
  const rawUrl = resolveCalendarDeepLink((card.ctaUrl || '').trim(), canUseHrRoutes);

  // Translate explicit mobile or web deep-link URLs to safe mobile routes
  if (rawUrl.startsWith('/projects')) {
    const [, queryStr = ''] = rawUrl.split('?');
    const sp = new URLSearchParams(queryStr);
    const pid = sp.get('project');
    const tab = sp.get('tab');
    const target = pid
      ? `/apps/projects/${encodeURIComponent(pid)}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`
      : '/apps/projects';
    return { label: hay.includes('mention') ? 'Inspect' : 'Review', route: target as Href, icon: 'arrow.right' };
  }
  if (rawUrl.startsWith('/project-dashboard') || rawUrl.startsWith('/milestones') || rawUrl.startsWith('/resource-allocation')) {
    return { label: 'Inspect', route: '/apps/projects' as Href, icon: 'arrow.right' };
  }
  if (rawUrl.startsWith('/timesheets') || rawUrl.startsWith('/hr/attendance/timesheets')) {
    return {
      label: 'Review',
      route: (canUseHrRoutes ? '/hr/timesheets' : '/ess/timesheet') as Href,
      icon: 'clock',
    };
  }
  if (rawUrl.startsWith('/hr/') || rawUrl.startsWith('/ess/') || rawUrl.startsWith('/apps/') || rawUrl.startsWith('/sheets/')) {
    const label: ContextualAction['label'] = hay.includes('approv')
      ? 'Approve'
      : hay.includes('payroll') || hay.includes('run')
        ? 'Open Run'
        : hay.includes('review') || hay.includes('leave')
          ? 'Review'
          : 'Inspect';
    return { label, route: rawUrl as Href, icon: 'arrow.right' };
  }

  if (
    hay.includes('payroll') ||
    hay.includes('pay run') ||
    hay.includes('disburse') ||
    hay.includes('treasury') ||
    hay.includes('payout') ||
    hay.includes('cutoff') ||
    rawUrl.includes('/payroll')
  ) {
    if (canUseHrRoutes) {
      return {
        label: hay.includes('approv') ? 'Approve' : 'Open Run',
        route: '/hr/payroll' as Href,
        icon: 'banknote',
      };
    }
    return {
      label: 'Inspect',
      route: '/ess/payroll' as Href,
      icon: 'creditcard',
    };
  }

  if (hay.includes('payslip') || hay.includes('salary') || hay.includes('tax')) {
    return {
      label: 'Inspect',
      route: (canUseHrRoutes ? '/hr/payroll' : '/ess/payroll') as Href,
      icon: 'receipt',
    };
  }

  if (hay.includes('approv') || hay.includes('pending')) {
    return {
      label: canUseHrRoutes ? 'Approve' : 'Review',
      route: (canUseHrRoutes ? '/hr/approvals' : '/ess/leave') as Href,
      icon: 'checkmark.circle',
    };
  }

  if (hay.includes('leave')) {
    return {
      label: 'Review',
      route: (canUseHrRoutes ? '/hr/leave' : '/ess/leave') as Href,
      icon: 'calendar',
    };
  }

  if (hay.includes('expense') || hay.includes('claim') || hay.includes('reimburse')) {
    return {
      label: 'Review',
      route: (canUseHrRoutes ? '/hr/approvals' : '/ess/expenses') as Href,
      icon: 'receipt',
    };
  }

  if (hay.includes('attendance') || hay.includes('regulariz') || hay.includes('shift')) {
    return {
      label: 'Review',
      route: (canUseHrRoutes ? '/hr/attendance' : '/ess/timesheet') as Href,
      icon: 'clock',
    };
  }

  if (hay.includes('project') || hay.includes('task') || hay.includes('sprint') || hay.includes('milestone')) {
    return {
      label: 'Inspect',
      route: '/apps/projects' as Href,
      icon: 'kanban',
    };
  }

  if (hay.includes('mention') || hay.includes('chat') || hay.includes('comment') || hay.includes('message')) {
    return {
      label: 'Inspect',
      route: '/chat' as Href,
      icon: 'bubble',
    };
  }

  if (card.isBroadcast || card.imageUrl || card.category === 'wishes' || card.category === 'maintenance') {
    return {
      label: 'Inspect',
      openBroadcast: true,
      icon: 'arrow.up.right',
    };
  }

  return {
    label: 'Inspect',
    route: (canUseHrRoutes ? '/hr/compliance' : '/ess/support') as Href,
    icon: 'arrow.right',
  };
}

function iconSpecForCard(
  card: UnifiedNotificationCard,
  theme: ThemePalette
): {
  symbol: AppSymbolName;
  tint: ColorValue;
  pillLabel?: string;
  pillTone?: BadgeTone;
} {
  const cat = card.category.toLowerCase();
  const hay = `${cat} ${card.sourceModule} ${card.title}`.toLowerCase();
  if (card.highPriority || cat === 'security' || card.severity === 'critical') {
    return {
      symbol: 'exclamationmark.circle',
      tint: theme.danger,
      pillLabel: cat === 'security' ? 'Security' : undefined,
      pillTone: 'danger',
    };
  }
  if (cat === 'maintenance' || card.severity === 'maintenance') {
    return {
      symbol: 'wrench',
      tint: theme.accentInfo,
      pillLabel: 'Maintenance',
      pillTone: 'warning',
    };
  }
  if (cat === 'wishes') {
    return {
      symbol: 'gift.fill',
      tint: theme.accentViolet,
      pillLabel: 'Wishes',
      pillTone: 'violet',
    };
  }
  if (
    cat === 'billing' ||
    hay.includes('payroll') ||
    hay.includes('payslip') ||
    hay.includes('billing') ||
    hay.includes('disburse')
  ) {
    return {
      symbol: 'creditcard',
      tint: theme.accentInfo,
      pillLabel: 'Payroll',
      pillTone: 'info',
    };
  }
  if (hay.includes('approv')) {
    return {
      symbol: 'checkmark.circle',
      tint: theme.warning,
      pillLabel: 'Approval',
      pillTone: 'warning',
    };
  }
  if (hay.includes('leave')) {
    return { symbol: 'calendar', tint: theme.warning, pillLabel: 'Leave', pillTone: 'warning' };
  }
  if (hay.includes('chat') || hay.includes('mention') || hay.includes('comment')) {
    return { symbol: 'bubble', tint: theme.accentViolet, pillLabel: 'Mention', pillTone: 'violet' };
  }
  return { symbol: 'bell', tint: theme.accentInfo };
}

/**
 * Reanimated In-App Notifications Center (Paydesk M01b):
 * - Top greeting bar with workspace mark, Mark-all-read action & user avatar
 * - Segmented control (`Notifications` | `Insights`) with swipeable tab content
 * - Category chips (`All`, `Approvals`, `Payroll`, `Mentions`, `System`) + `Unread` toggle pill
 * - Chronological sections (`TODAY`, `YESTERDAY`, `THIS WEEK`, `EARLIER`) with high-priority accents
 * - Contextual deep-link action pills (`Review`, `Open Run`, `Approve`, `Inspect`)
 * - Persistent `Email me a daily summary` preference synced with `paydeskApi`
 */
export function ReanimatedNotificationsCenter() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const canUseHrRoutes = activeWorkspaceMode === 'hr' && isHrUser(user);
  const openPopup = useBroadcastPopupStore((s) => s.openPopup);
  const dismissedLegacyIds = useBroadcastPopupStore((s) => s.dismissedLegacyIds);
  const dismissLegacyId = useBroadcastPopupStore((s) => s.dismissLegacyId);
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [mainTab, setMainTab] = useState<'notifications' | 'insights'>('notifications');
  const [chipFilter, setChipFilter] = useState<CategoryFilterKey>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const PAGE_LIMIT = 25;
  const [detailCard, setDetailCard] = useState<UnifiedNotificationCard | null>(null);
  const [optimisticDailySummary, setOptimisticDailySummary] = useState<boolean | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [optimisticReadIds, setOptimisticReadIds] = useState<string[]>([]);
  const [optimisticUnreadIds, setOptimisticUnreadIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [swipeBanner, setSwipeBanner] = useState<{
    id: string;
    kind: 'read' | 'unread' | 'dismissed';
    title: string;
  } | null>(null);

  const serverFilter = SERVER_SUPPORTED_FILTERS.has(chipFilter)
    ? unreadOnly && chipFilter === 'all'
      ? 'unread'
      : chipFilter
    : unreadOnly
      ? 'unread'
      : 'all';

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications', serverFilter, searchText, yearFilter, monthFilter, page, PAGE_LIMIT],
    queryFn: () =>
      hrmsApi.getPlatformNotificationsInbox({
        filter: serverFilter,
        search: searchText.trim() || undefined,
        year: yearFilter,
        month: monthFilter,
        page,
        limit: PAGE_LIMIT,
      }),
  });

  const detailId = detailCard ? detailCard.id.replace(/^broadcast:/, '') : null;
  const detailQuery = useQuery({
    queryKey: ['platform-notification-detail', detailId],
    enabled: Boolean(detailId),
    queryFn: () => hrmsApi.getPlatformNotificationDetail(detailId!),
    retry: false,
  });

  const ackMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.acknowledgePlatformNotification(id),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['platform-notification-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] }),
      ]);
    },
  });

  const broadcastsQuery = useQuery<PlatformBroadcastItem[]>({
    queryKey: ['platform-active-broadcasts'],
    queryFn: () => hrmsApi.getActivePlatformBroadcasts(),
    retry: false,
  });

  const prefsQuery = useQuery({
    queryKey: ['paydesk-notification-prefs'],
    queryFn: () => paydeskApi.getNotificationPrefs(),
    enabled: canUseHrRoutes,
    retry: false,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.markNotificationRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

  const markUnreadMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.markNotificationUnread(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => hrmsApi.markAllNotificationsRead(),
    onSuccess: async () => {
      void notifySuccess();
      setOptimisticUnreadIds([]);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async (card: UnifiedNotificationCard) => {
      if (card.id.startsWith('broadcast:')) {
        const bid = card.id.replace(/^broadcast:/, '');
        await dismissLegacyId(bid);
        return hrmsApi.dismissPlatformNotification(bid);
      }
      return hrmsApi.deleteNotification(card.id);
    },
    onSuccess: async (_data, card) => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
      if (card.isBroadcast) {
        await queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
      }
    },
    onError: (err: unknown) => {
      void notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to dismiss notification.');
    },
  });

  const clearReadMutation = useMutation({
    mutationFn: () => hrmsApi.clearReadNotifications(),
    onSuccess: async () => {
      void notifySuccess();
      setActionError(null);
      setOptimisticReadIds([]);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to clear read notifications.');
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      const broadcastCards = unifiedCards.filter(
        (c) => c.id.startsWith('broadcast:') && c.dismissible !== false
      );
      const settled = await Promise.allSettled([
        hrmsApi.clearAllNotifications(),
        ...broadcastCards.map(async (c) => {
          const bid = c.id.replace(/^broadcast:/, '');
          await dismissLegacyId(bid);
          return hrmsApi.dismissPlatformNotification(bid);
        }),
      ]);
      const rejected = settled.filter(
        (res): res is PromiseRejectedResult => res.status === 'rejected'
      );
      if (rejected.length > 0) {
        const firstErr = rejected[0].reason;
        throw new Error(
          firstErr instanceof Error
            ? firstErr.message
            : `Failed to clear ${rejected.length} notification item(s).`
        );
      }
    },
    onSuccess: async () => {
      void notifySuccess();
      setActionError(null);
      setDismissedIds([]);
      setOptimisticReadIds([]);
      setOptimisticUnreadIds([]);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setActionError(
        err instanceof Error ? err.message : 'Some notifications could not be cleared. Please retry.'
      );
      void queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
    },
  });

  const updatePrefsMutation = useMutation({
    mutationFn: async (nextValue: boolean) => {
      const current = prefsQuery.data || {};
      const currentChannels =
        current.channels && typeof current.channels === 'object'
          ? (current.channels as Record<string, unknown>)
          : {};
      return paydeskApi.updateNotificationPrefs({
        dailyEmailSummary: nextValue,
        autopilotDailyDigest: nextValue,
        emailDailySummary: nextValue,
        channels: {
          ...currentChannels,
          email: nextValue ? true : Boolean(currentChannels.email ?? true),
        },
      });
    },
    onSuccess: async (updated) => {
      void notifySuccess();
      setPrefsError(null);
      queryClient.setQueryData(['paydesk-notification-prefs'], updated);
      setOptimisticDailySummary(null);
    },
    onError: (err: unknown) => {
      void notifyError();
      setOptimisticDailySummary(null);
      setPrefsError(
        err instanceof Error ? err.message : 'Could not update daily summary preference.'
      );
    },
  });

  const serverDailySummary = useMemo(() => {
    const data = prefsQuery.data;
    if (!data) return true;
    if (typeof data.dailyEmailSummary === 'boolean') return data.dailyEmailSummary;
    if (typeof data.emailDailySummary === 'boolean') return data.emailDailySummary;
    if (typeof data.autopilotDailyDigest === 'boolean') return data.autopilotDailyDigest;
    return true;
  }, [prefsQuery.data]);

  const dailySummaryEnabled = optimisticDailySummary ?? serverDailySummary;

  const handleToggleDailySummary = (next: boolean) => {
    setPrefsError(null);
    setOptimisticDailySummary(next);
    updatePrefsMutation.mutate(next);
  };

  const unifiedCards = useMemo<UnifiedNotificationCard[]>(() => {
    const out: UnifiedNotificationCard[] = [];
    const seenBroadcastIds = new Set<string>();
    const rawRows = notificationsQuery.data?.notifications || [];

    // 1. User's persisted System & Workspace Notifications
    for (const raw of rawRows) {
      const meta =
        raw.metadataJson && typeof raw.metadataJson === 'object'
          ? (raw.metadataJson as Record<string, unknown>)
          : {};
      const broadcastId = asStr(meta.broadcastId || raw.globalNotificationId);
      if (broadcastId) seenBroadcastIds.add(broadcastId);

      const severityRaw = asStr(meta.severity || raw.severity, 'info').toLowerCase();
      const severity: UnifiedNotificationCard['severity'] =
        severityRaw === 'critical' || severityRaw === 'maintenance' || severityRaw === 'warning'
          ? severityRaw
          : 'info';
      const mod = asStr(raw.module || raw.type || meta.category, 'system').toLowerCase();
      const cat = asStr(meta.category, mod).toLowerCase();
      const highPriority = Boolean(
        meta.highPriority || severity === 'critical' || cat === 'security' || mod === 'security'
      );
      const attMeta =
        meta.attachmentMetadata && typeof meta.attachmentMetadata === 'object'
          ? (meta.attachmentMetadata as Record<string, unknown>)
          : {};

      out.push({
        id: asStr(raw.id, `n-${out.length}`),
        title: asStr(raw.title, 'Workspace Notification'),
        body: asStr(raw.body || raw.message || raw.description, 'Update from Master HRMS'),
        category: cat,
        severity,
        highPriority,
        createdAt: asStr(raw.createdAt || raw.timestamp, new Date().toISOString()),
        read: Boolean(raw.readAt || raw.read),
        imageUrl: asStr(meta.imageUrl || raw.imageUrl) || null,
        ctaLabel: asStr(meta.ctaLabel) || null,
        ctaUrl: asStr(meta.ctaUrl || raw.linkTo) || null,
        startsAt: asStr(meta.startsAt) || undefined,
        endsAt: asStr(meta.endsAt) || null,
        dismissible: meta.dismissible !== false,
        isBroadcast: Boolean(broadcastId || meta.source === 'platform_broadcast'),
        sourceModule: mod,
        attachmentUrl: asStr(attMeta.url || meta.attachmentUrl) || null,
        attachmentName: asStr(attMeta.fileName || meta.attachmentName) || null,
      });
    }

    // 2. Active Platform Broadcasts on page 1 without search restriction
    if (page === 1 && !searchText.trim() && yearFilter === 'ALL' && monthFilter === 'ALL') {
      for (const b of broadcastsQuery.data || []) {
        if (seenBroadcastIds.has(b.id) || b.dismissedAt || dismissedLegacyIds.includes(b.id)) continue;
        const highPriority = b.severity === 'critical' || b.category === 'security';
        out.push({
          id: `broadcast:${b.id}`,
          title: b.title,
          body: b.message,
          category: b.category || (b.severity === 'maintenance' ? 'maintenance' : 'announcement'),
          severity: b.severity,
          highPriority,
          createdAt: b.startsAt || b.updatedAt || new Date().toISOString(),
          read: false,
          imageUrl: b.imageUrl || null,
          ctaLabel: b.ctaLabel || null,
          ctaUrl: b.ctaUrl || null,
          startsAt: b.startsAt,
          endsAt: b.endsAt || null,
          dismissible: b.dismissible !== false,
          requireAcknowledgement: Boolean(b.requireAcknowledgement),
          acknowledgedAt: b.acknowledgedAt || null,
          isBroadcast: true,
          sourceModule: b.category || 'platform_broadcast',
        });
      }
    }

    return out
      .filter((item) => !dismissedIds.includes(item.id))
      .map((item) => {
        if (optimisticUnreadIds.includes(item.id)) return { ...item, read: false };
        if (optimisticReadIds.includes(item.id)) return { ...item, read: true };
        return item;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [broadcastsQuery.data, dismissedIds, dismissedLegacyIds, monthFilter, notificationsQuery.data, optimisticReadIds, optimisticUnreadIds, page, searchText, yearFilter]);

  const filteredCards = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return unifiedCards.filter((c) => {
      if (unreadOnly && c.read) return false;
      if (!matchesCategory(c, chipFilter)) return false;
      if (q && !`${c.title} ${c.body} ${c.category} ${c.sourceModule}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [chipFilter, searchText, unreadOnly, unifiedCards]);

  const totalServerNotifications = Math.max(
    notificationsQuery.data?.total || 0,
    filteredCards.length
  );
  const totalPages = Math.max(1, Math.ceil((notificationsQuery.data?.total || 0) / PAGE_LIMIT));

  const groupedByChrono = useMemo(() => {
    const map: Record<ChronoBucketKey, UnifiedNotificationCard[]> = {
      today: [],
      yesterday: [],
      this_week: [],
      earlier: [],
    };
    for (const card of filteredCards) {
      const bucket = resolveChronoBucket(card.createdAt);
      map[bucket].push(card);
    }
    // Surface high-priority items at the top within each chronological bucket
    for (const key of Object.keys(map) as ChronoBucketKey[]) {
      map[key].sort((a, b) => {
        if (a.highPriority !== b.highPriority) return a.highPriority ? -1 : 1;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
    }
    return map;
  }, [filteredCards]);

  const unreadCount = Math.max(
    notificationsQuery.data?.unreadCount || 0,
    unifiedCards.filter((c) => !c.read).length
  );

  const readCount = useMemo(
    () => unifiedCards.filter((c) => c.read).length,
    [unifiedCards]
  );

  const insights = useMemo(() => {
    let maintenance = 0;
    let wishes = 0;
    let broadcasts = 0;
    let security = 0;
    let payroll = 0;
    let approvals = 0;
    for (const c of unifiedCards) {
      if (c.isBroadcast) broadcasts++;
      if (c.category === 'maintenance' || c.severity === 'maintenance') maintenance++;
      if (c.category === 'wishes') wishes++;
      if (c.highPriority) security++;
      if (matchesCategory(c, 'payroll')) payroll++;
      if (matchesCategory(c, 'approvals')) approvals++;
    }
    return { maintenance, wishes, broadcasts, security, payroll, approvals };
  }, [unifiedCards]);

  const openBroadcastForCard = (card: UnifiedNotificationCard) => {
    openPopup({
      id: card.id.replace(/^broadcast:/, ''),
      title: card.title,
      message: card.body,
      severity: card.severity,
      category: card.category as PlatformBroadcastItem['category'],
      displayMode: 'popup',
      imageUrl: card.imageUrl || null,
      ctaLabel: card.ctaLabel || null,
      ctaUrl: card.ctaUrl || null,
      dismissible: card.dismissible !== false,
      startsAt: card.startsAt || card.createdAt,
      endsAt: card.endsAt || null,
    });
    router.push('/sheets/broadcast-popup' as Href);
  };

  const markCardReadIfNeeded = (card: UnifiedNotificationCard) => {
    if (!card.read) {
      setOptimisticUnreadIds((prev) => prev.filter((id) => id !== card.id));
      setOptimisticReadIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
      if (!card.id.startsWith('broadcast:')) {
        markReadMutation.mutate(card.id);
      }
    }
  };

  const handleMarkCardUnread = (card: UnifiedNotificationCard) => {
    void impactLight();
    setOptimisticReadIds((prev) => prev.filter((id) => id !== card.id));
    setOptimisticUnreadIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    if (!card.id.startsWith('broadcast:')) {
      markUnreadMutation.mutate(card.id);
    }
    setSwipeBanner({ id: card.id, kind: 'unread', title: card.title });
  };

  const handleSwipeMarkRead = (card: UnifiedNotificationCard) => {
    markCardReadIfNeeded(card);
    void notifySuccess();
    setSwipeBanner({ id: card.id, kind: 'read', title: card.title });
  };

  const handleRemoveCard = (card: UnifiedNotificationCard) => {
    void impactLight();
    setDismissedIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    deleteNotificationMutation.mutate(card);
    setSwipeBanner({ id: card.id, kind: 'dismissed', title: card.title });
  };

  const handleSwipeDismiss = (card: UnifiedNotificationCard) => {
    handleRemoveCard(card);
  };

  const handleUndoSwipe = () => {
    if (!swipeBanner) return;
    void impactLight();
    if (swipeBanner.kind === 'read') {
      setOptimisticReadIds((prev) => prev.filter((id) => id !== swipeBanner.id));
      setOptimisticUnreadIds((prev) => (prev.includes(swipeBanner.id) ? prev : [...prev, swipeBanner.id]));
      if (!swipeBanner.id.startsWith('broadcast:')) {
        markUnreadMutation.mutate(swipeBanner.id);
      }
    } else if (swipeBanner.kind === 'unread') {
      setOptimisticUnreadIds((prev) => prev.filter((id) => id !== swipeBanner.id));
      setOptimisticReadIds((prev) => (prev.includes(swipeBanner.id) ? prev : [...prev, swipeBanner.id]));
      if (!swipeBanner.id.startsWith('broadcast:')) {
        markReadMutation.mutate(swipeBanner.id);
      }
    }
    setSwipeBanner(null);
  };

  const handlePressCard = (card: UnifiedNotificationCard) => {
    void impactLight();
    markCardReadIfNeeded(card);
    setDetailCard(card);
  };

  const handlePressActionPill = (card: UnifiedNotificationCard, action: ContextualAction) => {
    void impactLight();
    markCardReadIfNeeded(card);
    if (action.openBroadcast) {
      openBroadcastForCard(card);
      return;
    }
    if (action.route) {
      const verdict = resolveAuthorizedMobileDeepLink(
        String(action.route),
        user?.tenantId,
        user,
        activeWorkspaceMode,
        mobileBootstrap
      );
      router.push(verdict.route as Href);
    }
  };

  const displayName = user?.fullName || user?.email?.split('@')[0] || 'there';
  const firstName = displayName.split(/\s+/)[0];

  const renderNotificationCard = (card: UnifiedNotificationCard, idx: number) => {
    const icon = iconSpecForCard(card, theme);
    const imgUri = resolveImgUri(card.imageUrl);
    const action = resolveContextualAction(card, canUseHrRoutes);
    const isHigh = card.highPriority;
    const cardBg = isHigh
      ? theme.bgDangerSoft
      : card.category === 'wishes'
        ? theme.bgVioletSoft
        : theme.bgInfoSoft;

    return (
      <StaggerReveal key={card.id} index={Math.min(idx, 8)} layout>
        <SpringDraggableCard
          onSwipeRight={() => handleSwipeMarkRead(card)}
          onSwipeLeft={() => handleSwipeDismiss(card)}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${card.title}. ${card.body}`}
            onPress={() => handlePressCard(card)}
            style={({ pressed }) => [
              styles.notifCard,
              {
                backgroundColor: pressed ? highlightColor : cardBg,
                borderColor: isHigh ? theme.danger : theme.border,
                opacity: card.read ? 0.88 : 1,
              },
            ]}
          >
            {isHigh ? (
              <View
                pointerEvents="none"
                style={[styles.highPriorityAccentBar, { backgroundColor: theme.danger }]}
              />
            ) : null}

            <View style={styles.cardRow}>
              {/* Rounded Icon Tile */}
              <View style={[styles.iconTile, { backgroundColor: theme.bgSurface }]}>
                <AppSymbol name={icon.symbol} size={20} color={icon.tint} weight="semibold" />
                {!card.read ? (
                  <View
                    style={[
                      styles.unreadBadgeDot,
                      {
                        backgroundColor: isHigh ? theme.danger : theme.accentInfo,
                        borderColor: theme.bgSurface,
                      },
                    ]}
                  />
                ) : null}
              </View>

              <View style={styles.cardBody}>
                <View style={styles.cardTitleRow}>
                  <View style={styles.titleCluster}>
                    <AppText
                      variant="bodySemiBold"
                      color={theme.textPrimary}
                      numberOfLines={1}
                      style={styles.titleShrink}
                    >
                      {card.title}
                    </AppText>
                    {isHigh ? (
                      <PaydeskStatusPill label="Urgent" tone="blocked" pulseDot />
                    ) : icon.pillLabel ? (
                      <AppBadge label={icon.pillLabel} tone={icon.pillTone || 'info'} />
                    ) : null}
                  </View>
                  <AppText variant="micro" color={theme.textMuted}>
                    {formatRelativeTime(card.createdAt)}
                  </AppText>
                </View>

                <AppText variant="caption" color={theme.textSecondary} numberOfLines={3} style={styles.messageText}>
                  {card.body}
                </AppText>

                {imgUri ? (
                  <View style={[styles.thumbWrap, { borderColor: theme.border }]}>
                    <Image
                      source={{ uri: imgUri }}
                      style={styles.thumbImage}
                      contentFit="cover"
                      transition={220}
                    />
                  </View>
                ) : null}

                {/* Contextual Deep-Link Action Pill + Unread / Remove Controls */}
                <View style={styles.cardActionFooter}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${action.label} ${card.title}`}
                    onPress={() => handlePressActionPill(card, action)}
                    style={({ pressed }) => [
                      styles.actionPill,
                      {
                        backgroundColor: pressed ? highlightColor : theme.bgSurface,
                        borderColor: isHigh ? theme.danger : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={isHigh ? theme.danger : theme.accentInfo}
                    >
                      {action.label}
                    </AppText>
                    <AppSymbol
                      name={action.icon}
                      size={11}
                      color={isHigh ? theme.danger : theme.accentInfo}
                      weight="semibold"
                    />
                  </Pressable>
                  <View style={styles.cardUtilityActions}>
                    {card.read && !card.id.startsWith('broadcast:') ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Mark ${card.title} as unread`}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleMarkCardUnread(card);
                        }}
                        style={({ pressed }) => [
                          styles.iconActionBtn,
                          {
                            backgroundColor: pressed ? highlightColor : theme.bgSurface,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <AppSymbol name="envelope" size={12} color={theme.accentInfo} weight="semibold" />
                        <AppText variant="micro" color={theme.accentInfo}>
                          Unread
                        </AppText>
                      </Pressable>
                    ) : null}
                    {card.dismissible !== false ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${card.title}`}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleRemoveCard(card);
                        }}
                        style={({ pressed }) => [
                          styles.iconActionBtn,
                          {
                            backgroundColor: pressed ? highlightColor : theme.bgSurface,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <AppSymbol name="trash" size={12} color={theme.danger} weight="semibold" />
                        <AppText variant="micro" color={theme.danger}>
                          Remove
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            </View>
          </Pressable>
        </SpringDraggableCard>
      </StaggerReveal>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Greeting Row */}
      <View style={styles.greetingBar}>
        <View style={styles.greetingLeft}>
          <View style={[styles.brandBolt, { backgroundColor: theme.accentInfo }]}>
            <AppSymbol name="bolt" size={14} color={CallSurfaceTokens.onDark} weight="bold" />
          </View>
          <AppText variant="cardTitle" color={theme.textPrimary} numberOfLines={1}>
            Welcome back, {firstName}
          </AppText>
        </View>
        <View style={styles.greetingRight}>
          <MotionPresence visible={unreadCount > 0}>
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications read"
              onPress={() => markAllMutation.mutate()}
              pressScale={0.94}
              style={[
                styles.markAllBtn,
                { backgroundColor: theme.bgBrandSoft },
              ]}
            >
              <AppText variant="micro" color={theme.brandPrimary}>
                Mark read ({unreadCount})
              </AppText>
            </SpringPressable>
          </MotionPresence>
          <UserAvatar name={displayName} avatarUrl={user?.avatarUrl} size={32} />
        </View>
      </View>

      {/* Morphing Segmented Control: Notifications | Insights */}
      <MorphSegmentedControl<'notifications' | 'insights'>
        testID="notifications-mode-segmented"
        value={mainTab}
        onChange={setMainTab}
        options={[
          { value: 'notifications', label: 'Notifications', icon: 'bell' },
          { value: 'insights', label: 'Insights', icon: 'chart.bar' },
        ]}
      />

      {/* Swipe Action Feedback & Undo Banner (150ms fast exit) */}
      <MotionPresence visible={Boolean(swipeBanner)}>
        <View
          style={[
            styles.swipeUndoBar,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <AppSymbol
            name={
              swipeBanner?.kind === 'read'
                ? 'checkmark.circle'
                : swipeBanner?.kind === 'unread'
                  ? 'envelope'
                  : 'trash'
            }
            filled={swipeBanner?.kind === 'read'}
            size={16}
            color={
              swipeBanner?.kind === 'read'
                ? theme.success
                : swipeBanner?.kind === 'unread'
                  ? theme.accentInfo
                  : theme.danger
            }
          />
          <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.titleShrink}>
            {swipeBanner?.kind === 'read'
              ? 'Marked read: '
              : swipeBanner?.kind === 'unread'
                ? 'Marked unread: '
                : 'Removed: '}
            {swipeBanner?.title || ''}
          </AppText>
          <View style={styles.undoActions}>
            {swipeBanner?.kind !== 'dismissed' ? (
              <SpringPressable
                accessibilityRole="button"
                accessibilityLabel="Undo notification action"
                onPress={handleUndoSwipe}
                pressScale={0.94}
                style={[styles.undoBtn, { backgroundColor: theme.bgBrandSoft }]}
              >
                <AppSymbol name="arrow.uturn.backward" size={12} color={theme.brandPrimary} weight="semibold" />
                <AppText variant="micro" color={theme.brandPrimary}>
                  Undo
                </AppText>
              </SpringPressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss notice"
              hitSlop={8}
              onPress={() => setSwipeBanner(null)}
            >
              <AppSymbol name="xmark" size={13} color={theme.textMuted} weight="semibold" />
            </Pressable>
          </View>
        </View>
      </MotionPresence>

      <SwipeTabView
        tabs={['notifications', 'insights'] as const}
        value={mainTab}
        onChange={setMainTab}
        style={styles.swipeGap}
      >
        {mainTab === 'insights' ? (
          <MotionLayoutView style={styles.insightsStack}>
            <View style={styles.kpiRow}>
              <StaggerReveal index={0} style={styles.kpiFlex}>
                <AppCard padding={14} style={styles.kpiCard}>
                  <RollingNumber value={insights.security} variant="h1" color={theme.danger} />
                  <AppText variant="caption" color={theme.textSecondary}>
                    High-Priority
                  </AppText>
                </AppCard>
              </StaggerReveal>
              <StaggerReveal index={1} style={styles.kpiFlex}>
                <AppCard padding={14} style={styles.kpiCard}>
                  <RollingNumber value={unreadCount} variant="h1" color={theme.accentInfo} />
                  <AppText variant="caption" color={theme.textSecondary}>
                    Unread Alerts
                  </AppText>
                </AppCard>
              </StaggerReveal>
            </View>

            <View style={styles.kpiRow}>
              <StaggerReveal index={2} style={styles.kpiFlex}>
                <AppCard padding={14} style={styles.kpiCard}>
                  <RollingNumber value={insights.approvals} variant="h1" color={theme.warning} />
                  <AppText variant="caption" color={theme.textSecondary}>
                    Approvals
                  </AppText>
                </AppCard>
              </StaggerReveal>
              <StaggerReveal index={3} style={styles.kpiFlex}>
                <AppCard padding={14} style={styles.kpiCard}>
                  <RollingNumber value={insights.payroll} variant="h1" color={theme.accentViolet} />
                  <AppText variant="caption" color={theme.textSecondary}>
                    Payroll Updates
                  </AppText>
                </AppCard>
              </StaggerReveal>
            </View>

            <StaggerReveal index={4}>
              <AppCard padding={16} style={styles.insightSummaryCard}>
                <AppText variant="micro" color={theme.textMuted}>
                  DELIVERY SUMMARY
                </AppText>
                <View style={styles.summaryRow}>
                  <AppText variant="body" color={theme.textSecondary}>
                    Total Feed Items
                  </AppText>
                  <RollingNumber value={unifiedCards.length} variant="bodySemiBold" />
                </View>
                <View style={styles.summaryRow}>
                  <AppText variant="body" color={theme.textSecondary}>
                    Platform Broadcasts
                  </AppText>
                  <RollingNumber value={insights.broadcasts} variant="bodySemiBold" />
                </View>
                <View style={styles.summaryRow}>
                  <AppText variant="body" color={theme.textSecondary}>
                    Maintenance & Wishes
                  </AppText>
                  <RollingNumber value={insights.maintenance + insights.wishes} variant="bodySemiBold" />
                </View>
              </AppCard>
            </StaggerReveal>
          </MotionLayoutView>
        ) : (
          <MotionLayoutView style={styles.swipeGap}>
            {/* Search & Month/Year History Controls */}
            <AppCard padding={12} style={{ gap: 10 }}>
              <TextInput
                value={searchText}
                onChangeText={(txt) => {
                  setSearchText(txt);
                  setPage(1);
                }}
                placeholder="Search notifications, payroll, policies..."
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.searchInput,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {(['ALL', String(new Date().getFullYear()), String(new Date().getFullYear() - 1)] as const).map(
                  (yr) => {
                    const active = yearFilter === yr;
                    return (
                      <Pressable
                        key={`notif-yr-${yr}`}
                        onPress={() => {
                          setYearFilter(yr);
                          setPage(1);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textSecondary}
                        >
                          {yr === 'ALL' ? 'All Years' : yr}
                        </AppText>
                      </Pressable>
                    );
                  }
                )}
                {(['ALL', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const).map(
                  (m) => {
                    const active = monthFilter === m;
                    return (
                      <Pressable
                        key={`notif-mo-${m}`}
                        onPress={() => {
                          setMonthFilter(m);
                          setPage(1);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={active ? theme.textOnBrand : theme.textSecondary}
                        >
                          {m === 'ALL' ? 'All Months' : `M${m}`}
                        </AppText>
                      </Pressable>
                    );
                  }
                )}
              </ScrollView>
            </AppCard>

            {/* All 8 Category Filter Chips matching WebApp */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {FILTER_CHIPS.map((fc) => {
                const active = chipFilter === fc.key;
                return (
                  <Pressable
                    key={fc.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      void impactLight();
                      setChipFilter(fc.key);
                      setPage(1);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="micro"
                      color={active ? theme.textOnBrand : theme.textSecondary}
                    >
                      {fc.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.filterToolbarRow}>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: unreadOnly }}
                accessibilityLabel="Filter unread notifications only"
                onPress={() => {
                  void impactLight();
                  setUnreadOnly((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  styles.unreadChip,
                  {
                    backgroundColor: unreadOnly
                      ? theme.brandPrimary
                      : pressed
                        ? highlightColor
                        : theme.bgSurface,
                    borderColor: unreadOnly ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.unreadChipDot,
                    {
                      backgroundColor: unreadOnly ? theme.textOnBrand : theme.accentInfo,
                    },
                  ]}
                />
                <AppText
                  variant="micro"
                  color={unreadOnly ? theme.textOnBrand : theme.textSecondary}
                  tabular
                >
                  Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
                </AppText>
              </Pressable>

              {readCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear read notifications"
                  disabled={clearReadMutation.isPending}
                  onPress={() => {
                    void impactLight();
                    clearReadMutation.mutate();
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: pressed ? highlightColor : theme.bgSurface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.textSecondary} tabular>
                    Clear read ({readCount})
                  </AppText>
                </Pressable>
              ) : null}

              {unifiedCards.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear all notifications"
                  disabled={clearAllMutation.isPending}
                  onPress={() => {
                    void impactLight();
                    clearAllMutation.mutate();
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: pressed ? highlightColor : theme.bgDangerSoft,
                      borderColor: theme.danger,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.danger}>
                    Clear all
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            <SkeletonCrossfade
              isLoading={notificationsQuery.isLoading && broadcastsQuery.isLoading}
              skeleton={<EmployeeRowSkeleton count={5} />}
            >
              {notificationsQuery.isError && broadcastsQuery.isError ? (
                <ErrorState
                  message="Unable to load notifications."
                  onRetry={() => {
                    void notificationsQuery.refetch();
                    void broadcastsQuery.refetch();
                  }}
                />
              ) : filteredCards.length === 0 ? (
                <EmptyState
                  illustration="bell"
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title={unreadOnly ? 'All Caught Up' : 'No Notifications Yet'}
                  message={
                    unreadOnly
                      ? 'You have no unread alerts matching this filter.'
                      : 'Payroll approvals, mentions, broadcasts, and workspace updates appear here.'
                  }
                  actionLabel={unreadOnly || chipFilter !== 'all' ? 'Reset Filters' : undefined}
                  onAction={
                    unreadOnly || chipFilter !== 'all'
                      ? () => {
                          setUnreadOnly(false);
                          setChipFilter('all');
                        }
                      : undefined
                  }
                />
              ) : (
                <MotionLayoutView style={styles.sectionsStack}>
                  {CHRONO_SECTIONS.map((section) => {
                    const items = groupedByChrono[section.key];
                    if (items.length === 0) return null;
                    return (
                      <MotionLayoutView key={section.key} style={styles.sectionBlock}>
                        <View style={styles.sectionHeaderRow}>
                          <AppText variant="micro" color={theme.textMuted} style={styles.sectionHeader}>
                            {section.label}
                          </AppText>
                          <RollingNumber value={items.length} variant="micro" color={theme.textMuted} />
                        </View>
                        <MotionLayoutView style={styles.cardsStack}>
                          {items.map((c, idx) => renderNotificationCard(c, idx))}
                        </MotionLayoutView>
                      </MotionLayoutView>
                    );
                  })}
                  {totalPages > 1 ? (
                    <View style={styles.paginationRow}>
                      <AppButton
                        label="Prev"
                        variant="outline"
                        disabled={page <= 1}
                        onPress={() => setPage((p) => Math.max(1, p - 1))}
                      />
                      <AppText variant="captionSemiBold" tabular>
                        Page {page} / {totalPages} ({totalServerNotifications})
                      </AppText>
                      <AppButton
                        label="Next"
                        variant="outline"
                        disabled={page >= totalPages}
                        onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                      />
                    </View>
                  ) : null}
                </MotionLayoutView>
              )}
            </SkeletonCrossfade>
          </MotionLayoutView>
        )}
      </SwipeTabView>

      {/* Notification Detail Modal with Always-Closable Backdrop, 44x44 Header Close & Footer Close (GAP-M001) */}
      <Modal
        visible={Boolean(detailCard)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailCard(null)}
      >
        {detailCard ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close notification details"
            onPress={() => setDetailCard(null)}
            style={styles.modalBackdrop}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[styles.modalCardWrap, { backgroundColor: theme.bgSurface }]}
            >
              <View style={[styles.modalHeaderBar, { borderBottomColor: theme.border }]}>
                <AppText variant="cardTitle" color={theme.textPrimary} numberOfLines={1} style={styles.titleShrink}>
                  {detailCard.title}
                </AppText>
                <Pressable
                  testID="notification-detail-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Close notification detail"
                  onPress={() => setDetailCard(null)}
                  style={({ pressed }) => [
                    styles.modalCloseBtn,
                    { backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt },
                  ]}
                >
                  <AppSymbol name="xmark" size={16} color={theme.textPrimary} weight="semibold" />
                </Pressable>
              </View>
              <BottomSheetFrame
                title={detailCard.title}
                variant="sheet"
                hideNativeHeader
                onClose={() => setDetailCard(null)}
              >
                <ScrollView contentContainerStyle={styles.modalScroll}>
                  {(() => {
                    const detail = (detailQuery.data || {}) as Record<string, unknown>;
                    const displayCfg = (detail.displayConfig as Record<string, unknown> | undefined) || {};
                    const attMeta = (detail.attachmentMetadata as Record<string, unknown> | undefined) || {};
                    const imgSrc = resolveImgUri(asStr(detail.imageUrl) || detailCard.imageUrl);
                    const attUrl = asStr(attMeta.url) || detailCard.attachmentUrl || '';
                    const attName = asStr(attMeta.fileName) || detailCard.attachmentName || 'Download Attachment';
                    const senderName = asStr(detail.sender, 'MasterHRMS');
                    const pubDate = asStr(detail.publishedAt) || detailCard.createdAt;
                    const acknowledgedAt = asStr(detail.acknowledgedAt) || detailCard.acknowledgedAt || '';
                    const requireAck = Boolean(
                      displayCfg.requireAcknowledgement || detailCard.requireAcknowledgement
                    );
                    const actUrl = asStr(detail.actionUrl) || detailCard.ctaUrl || '';
                    const actLabel = asStr(detail.actionLabel) || detailCard.ctaLabel || 'Open Link';

                    return (
                      <View style={styles.modalBody}>
                        <View style={styles.badgeWrap}>
                          <AppBadge label={detailCard.category.toUpperCase()} tone="info" />
                          {acknowledgedAt ? (
                            <AppBadge label="Acknowledged" tone="success" />
                          ) : null}
                        </View>
                        <AppText variant="caption" color={theme.textMuted}>
                          From {senderName} · {formatShortDate(pubDate)}
                        </AppText>
                        {imgSrc ? (
                          <Image
                            source={{ uri: imgSrc }}
                            style={[styles.detailImage, { borderColor: theme.border }]}
                            contentFit="cover"
                          />
                        ) : null}
                        <AppText variant="body" selectable>
                          {asStr(detail.message) || detailCard.body}
                        </AppText>
                        {attUrl ? (
                          <AppButton
                            label={attName}
                            variant="outline"
                            onPress={() => {
                              const resolved = resolveImgUri(attUrl);
                              if (attUrl.startsWith('/api/')) {
                                void downloadAuthenticatedFile(attUrl, attName);
                              } else if (resolved) {
                                void Linking.openURL(resolved).catch(() => {});
                              }
                            }}
                          />
                        ) : null}
                        <View style={styles.modalFooter}>
                          <AppButton
                            label="Close"
                            variant="outline"
                            style={styles.flexOne}
                            onPress={() => setDetailCard(null)}
                          />
                          {!detailCard.id.startsWith('broadcast:') ? (
                            <AppButton
                              label="Mark Unread"
                              variant="outline"
                              style={styles.flexOne}
                              onPress={() => {
                                handleMarkCardUnread(detailCard);
                                setDetailCard(null);
                              }}
                            />
                          ) : null}
                          {actUrl ? (
                            <AppButton
                              label={actLabel}
                              variant="soft"
                              style={styles.flexOne}
                              onPress={() => {
                                setDetailCard(null);
                                const verdict = resolveAuthorizedMobileDeepLink(
                                  actUrl,
                                  user?.tenantId,
                                  user,
                                  activeWorkspaceMode,
                                  mobileBootstrap
                                );
                                if (verdict.allowed) {
                                  router.push(verdict.route as Href);
                                }
                              }}
                            />
                          ) : null}
                          {requireAck && !acknowledgedAt && detailId ? (
                            <AppButton
                              label={ackMutation.isPending ? 'Saving...' : 'Acknowledge'}
                              variant="primary"
                              style={styles.flexOne}
                              loading={ackMutation.isPending}
                              onPress={() => ackMutation.mutate(detailId)}
                            />
                          ) : null}
                        </View>
                      </View>
                    );
                  })()}
                </ScrollView>
              </BottomSheetFrame>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>

      <MotionPresence visible={Boolean(actionError)}>
        {actionError ? (
          <ExplainabilityNote
            tone="danger"
            message={actionError}
            actionLabel="Dismiss"
            onActionPress={() => setActionError(null)}
          />
        ) : null}
      </MotionPresence>

      {/* Persistent HR-Only Daily Summary Email Preference (hidden for ESS employees) */}
      {canUseHrRoutes ? (
        <PaydeskSectionCard noPadding>
          <PaydeskSettingRow
            icon="envelope"
            iconTone="pending"
            title="Email me a daily summary"
            subtitle="Morning digest of pending payroll & HR approvals"
            value={dailySummaryEnabled}
            onValueChange={handleToggleDailySummary}
            disabled={updatePrefsMutation.isPending}
            showSeparator={false}
          />
        </PaydeskSectionCard>
      ) : null}

      <MotionPresence visible={Boolean(prefsError)}>
        {prefsError ? (
          <ExplainabilityNote
            tone="danger"
            message={prefsError}
            actionLabel="Dismiss"
            onActionPress={() => setPrefsError(null)}
          />
        ) : null}
      </MotionPresence>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  swipeGap: {
    gap: 14,
  },
  greetingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greetingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  brandBolt: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  markAllBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCardWrap: {
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  modalHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalCloseBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: { padding: 16, paddingBottom: 32 },
  modalBody: { gap: 12 },
  badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailImage: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  flexOne: { flex: 1, minWidth: 110 },
  unreadChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadChipDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  sectionsStack: {
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionHeader: {
    letterSpacing: 0.7,
  },
  cardsStack: {
    gap: 10,
  },
  notifCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  highPriorityAccentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3.5,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadBadgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    borderWidth: 2,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  titleShrink: {
    flexShrink: 1,
  },
  messageText: {
    lineHeight: 18,
  },
  thumbWrap: {
    marginTop: 6,
    width: '100%',
    height: 118,
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  cardActionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  swipeHint: {
    opacity: 0.72,
  },
  swipeUndoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  undoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  undoBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  filterToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  cardUtilityActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiFlex: {
    flex: 1,
  },
  actionPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  insightsStack: {
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  insightSummaryCard: {
    gap: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
