import React, { useMemo, useState } from 'react';
import { type ColorValue, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Color, Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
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
}

type CategoryFilterKey = 'all' | 'approvals' | 'payroll' | 'mentions' | 'system';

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
  { key: 'mentions', label: 'Mentions' },
  { key: 'system', label: 'System' },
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

  if (filter === 'approvals') {
    return (
      hay.includes('approv') ||
      hay.includes('leave') ||
      hay.includes('request') ||
      hay.includes('claim') ||
      hay.includes('expense') ||
      hay.includes('regulariz') ||
      hay.includes('pending')
    );
  }
  if (filter === 'payroll') {
    return (
      hay.includes('payroll') ||
      hay.includes('payslip') ||
      hay.includes('salary') ||
      hay.includes('disburse') ||
      hay.includes('treasury') ||
      hay.includes('billing') ||
      hay.includes('payout') ||
      hay.includes('cutoff') ||
      hay.includes('cut-off') ||
      hay.includes('tax') ||
      hay.includes('ewa')
    );
  }
  if (filter === 'mentions') {
    return (
      hay.includes('mention') ||
      hay.includes('@') ||
      hay.includes('comment') ||
      hay.includes('chat') ||
      hay.includes('reply') ||
      hay.includes('message') ||
      hay.includes('tagged')
    );
  }
  if (filter === 'system') {
    return (
      Boolean(card.isBroadcast) ||
      card.category === 'maintenance' ||
      card.category === 'security' ||
      card.category === 'wishes' ||
      card.category === 'announcement' ||
      card.severity === 'maintenance' ||
      card.severity === 'critical' ||
      hay.includes('system') ||
      hay.includes('maintenance') ||
      hay.includes('security') ||
      hay.includes('policy')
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
  const canUseHrRoutes = activeWorkspaceMode === 'hr' && isHrUser(user);
  const openPopup = useBroadcastPopupStore((s) => s.openPopup);
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [mainTab, setMainTab] = useState<'notifications' | 'insights'>('notifications');
  const [chipFilter, setChipFilter] = useState<CategoryFilterKey>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [optimisticDailySummary, setOptimisticDailySummary] = useState<boolean | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [optimisticReadIds, setOptimisticReadIds] = useState<string[]>([]);
  const [optimisticUnreadIds, setOptimisticUnreadIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [swipeBanner, setSwipeBanner] = useState<{
    id: string;
    kind: 'read' | 'unread' | 'dismissed';
    title: string;
  } | null>(null);

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications'],
    queryFn: () => hrmsApi.getNotifications(),
  });

  const broadcastsQuery = useQuery<PlatformBroadcastItem[]>({
    queryKey: ['platform-active-broadcasts'],
    queryFn: () => hrmsApi.getActivePlatformBroadcasts(),
    retry: false,
  });

  const prefsQuery = useQuery({
    queryKey: ['paydesk-notification-prefs'],
    queryFn: () => paydeskApi.getNotificationPrefs(),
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
        return hrmsApi.dismissPlatformNotification(bid);
      }
      return hrmsApi.deleteNotification(card.id);
    },
    onSuccess: async (_data, card) => {
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
      if (card.isBroadcast) {
        await queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
      }
    },
  });

  const clearReadMutation = useMutation({
    mutationFn: () => hrmsApi.clearReadNotifications(),
    onSuccess: async () => {
      void notifySuccess();
      setOptimisticReadIds([]);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      const broadcastCards = unifiedCards.filter((c) => c.id.startsWith('broadcast:') && c.dismissible !== false);
      await Promise.allSettled([
        hrmsApi.clearAllNotifications(),
        ...broadcastCards.map((c) => hrmsApi.dismissPlatformNotification(c.id.replace(/^broadcast:/, ''))),
      ]);
    },
    onSuccess: async () => {
      void notifySuccess();
      setDismissedIds([]);
      setOptimisticReadIds([]);
      setOptimisticUnreadIds([]);
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['platform-active-broadcasts'] });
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

    // 1. User's persisted System & Workspace Notifications
    for (const raw of notificationsQuery.data || []) {
      const meta =
        raw.metadataJson && typeof raw.metadataJson === 'object'
          ? (raw.metadataJson as Record<string, unknown>)
          : {};
      const broadcastId = asStr(meta.broadcastId);
      if (broadcastId) seenBroadcastIds.add(broadcastId);

      const severityRaw = asStr(meta.severity, 'info').toLowerCase();
      const severity: UnifiedNotificationCard['severity'] =
        severityRaw === 'critical' || severityRaw === 'maintenance' || severityRaw === 'warning'
          ? severityRaw
          : 'info';
      const mod = asStr(raw.module || raw.type || meta.category, 'system').toLowerCase();
      const cat = asStr(meta.category, mod).toLowerCase();
      const highPriority = Boolean(
        meta.highPriority || severity === 'critical' || cat === 'security' || mod === 'security'
      );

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
      });
    }

    // 2. Active Platform Broadcasts not yet present in user's notification rows
    for (const b of broadcastsQuery.data || []) {
      if (seenBroadcastIds.has(b.id)) continue;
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
        isBroadcast: true,
        sourceModule: b.category || 'platform_broadcast',
      });
    }

    return out
      .filter((item) => !dismissedIds.includes(item.id))
      .map((item) => {
        if (optimisticUnreadIds.includes(item.id)) return { ...item, read: false };
        if (optimisticReadIds.includes(item.id)) return { ...item, read: true };
        return item;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [broadcastsQuery.data, dismissedIds, notificationsQuery.data, optimisticReadIds, optimisticUnreadIds]);

  const filteredCards = useMemo(() => {
    return unifiedCards.filter((c) => {
      if (unreadOnly && c.read) return false;
      return matchesCategory(c, chipFilter);
    });
  }, [chipFilter, unreadOnly, unifiedCards]);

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

  const unreadCount = useMemo(
    () => unifiedCards.filter((c) => !c.read).length,
    [unifiedCards]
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
    if (card.isBroadcast || card.imageUrl || card.category === 'wishes' || card.category === 'maintenance') {
      openBroadcastForCard(card);
      return;
    }
    const action = resolveContextualAction(card, canUseHrRoutes);
    if (action.route) {
      router.push(action.route);
    }
  };

  const handlePressActionPill = (card: UnifiedNotificationCard, action: ContextualAction) => {
    void impactLight();
    markCardReadIfNeeded(card);
    if (action.openBroadcast) {
      openBroadcastForCard(card);
      return;
    }
    if (action.route) {
      router.push(action.route);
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
            {/* Morphing Category Filter + Unread Toggle */}
            <MorphSegmentedControl<CategoryFilterKey>
              testID="notifications-filter-segmented"
              value={chipFilter}
              onChange={setChipFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'approvals', label: 'Approvals' },
                { value: 'payroll', label: 'Payroll' },
                { value: 'system', label: 'System' },
              ]}
            />

            <View style={styles.filterToolbarRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: chipFilter === 'mentions' }}
                onPress={() => {
                  void impactLight();
                  setChipFilter((prev) => (prev === 'mentions' ? 'all' : 'mentions'));
                }}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    backgroundColor:
                      chipFilter === 'mentions'
                        ? theme.accentViolet
                        : pressed
                          ? highlightColor
                          : theme.bgSurface,
                    borderColor: chipFilter === 'mentions' ? theme.accentViolet : theme.border,
                  },
                ]}
              >
                <AppText
                  variant="micro"
                  color={chipFilter === 'mentions' ? CallSurfaceTokens.onDark : theme.textSecondary}
                >
                  Mentions
                </AppText>
              </Pressable>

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
                </MotionLayoutView>
              )}
            </SkeletonCrossfade>
          </MotionLayoutView>
        )}
      </SwipeTabView>

      {/* Persistent Daily Summary Email Preference */}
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiFlex: {
    flex: 1,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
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
