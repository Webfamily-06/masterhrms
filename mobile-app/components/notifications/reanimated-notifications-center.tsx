import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, {
  FadeInDown,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { asStr } from '@/components/ess/helpers';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl } from '@/services/env';
import { hrmsApi, type PlatformBroadcastItem } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useBroadcastPopupStore } from '@/store/broadcast-popup-store';
import { CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';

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

const FILTER_CHIPS: readonly { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'broadcast', label: 'Broadcasts' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'wishes', label: 'Wishes' },
  { key: 'leave', label: 'Leave' },
  { key: 'payroll', label: 'Payroll' },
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

function resolveImgUri(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  const base = getApiBaseUrl().replace(/\/+$/, '');
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function iconSpecForCard(card: UnifiedNotificationCard): {
  symbol: AppSymbolName;
  tint: string;
  pillLabel?: string;
  pillTone?: BadgeTone;
} {
  const cat = card.category.toLowerCase();
  if (card.highPriority || cat === 'security' || card.severity === 'critical') {
    return {
      symbol: 'exclamationmark.circle',
      tint: '#E11D48',
      pillLabel: cat === 'security' ? 'Security' : undefined,
      pillTone: 'warning',
    };
  }
  if (cat === 'maintenance' || card.severity === 'maintenance') {
    return {
      symbol: 'wrench',
      tint: '#2563EB',
      pillLabel: 'Maintenance',
      pillTone: 'warning',
    };
  }
  if (cat === 'wishes') {
    return {
      symbol: 'gift.fill',
      tint: '#7C3AED',
      pillLabel: 'Wishes',
      pillTone: 'violet',
    };
  }
  if (cat === 'billing' || card.sourceModule.includes('payroll') || card.sourceModule.includes('billing')) {
    return {
      symbol: 'creditcard',
      tint: '#2563EB',
      pillLabel: cat === 'billing' ? 'Billing' : undefined,
      pillTone: 'info',
    };
  }
  if (card.sourceModule.includes('leave')) {
    return { symbol: 'calendar', tint: '#D97706' };
  }
  if (card.sourceModule.includes('chat')) {
    return { symbol: 'bubble', tint: '#7C3AED' };
  }
  return { symbol: 'bell', tint: '#2563EB' };
}

/**
 * Reanimated In-App Notifications Center modeled on the iOS Reference UI:
 * - Top greeting bar with workspace lightning mark & user avatar
 * - Segmented control (`Notifications` | `Insights`)
 * - `HIGH-PRIORITY` soft-rose cards with crisp white rounded icon tiles & relative timestamps
 * - `THIS WEEK` soft-sky cards with inline category pills, attached images & tap-to-open Popup Showcase
 */
export function ReanimatedNotificationsCenter() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const user = useAppStore((s) => s.user);
  const openPopup = useBroadcastPopupStore((s) => s.openPopup);

  const [mainTab, setMainTab] = useState<'notifications' | 'insights'>('notifications');
  const [chipFilter, setChipFilter] = useState<string>('all');

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications'],
    queryFn: () => hrmsApi.getNotifications(),
  });

  const broadcastsQuery = useQuery<PlatformBroadcastItem[]>({
    queryKey: ['platform-active-broadcasts'],
    queryFn: () => hrmsApi.getActivePlatformBroadcasts(),
    retry: false,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.markNotificationRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => hrmsApi.markAllNotificationsRead(),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-notifications'] });
    },
  });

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

    // 2. Active Platform Broadcasts not yet present in user's notification rows (e.g. newly onboarded user)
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

    return out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [broadcastsQuery.data, notificationsQuery.data]);

  const filteredCards = useMemo(() => {
    if (chipFilter === 'all') return unifiedCards;
    return unifiedCards.filter((c) => {
      const hay = `${c.category} ${c.sourceModule} ${c.title} ${c.body}`.toLowerCase();
      if (chipFilter === 'broadcast') return Boolean(c.isBroadcast);
      if (chipFilter === 'maintenance') return c.category === 'maintenance' || c.severity === 'maintenance' || hay.includes('maintenance');
      if (chipFilter === 'wishes') return c.category === 'wishes' || hay.includes('wish');
      if (chipFilter === 'leave') return hay.includes('leave');
      if (chipFilter === 'payroll') return hay.includes('payroll') || hay.includes('salary') || hay.includes('billing');
      return true;
    });
  }, [chipFilter, unifiedCards]);

  const highPriorityCards = useMemo(
    () => filteredCards.filter((c) => c.highPriority),
    [filteredCards]
  );

  const regularCards = useMemo(
    () => filteredCards.filter((c) => !c.highPriority),
    [filteredCards]
  );

  const unreadCount = useMemo(
    () => unifiedCards.filter((c) => !c.read).length,
    [unifiedCards]
  );

  const insights = useMemo(() => {
    let maintenance = 0;
    let wishes = 0;
    let broadcasts = 0;
    let security = 0;
    for (const c of unifiedCards) {
      if (c.isBroadcast) broadcasts++;
      if (c.category === 'maintenance' || c.severity === 'maintenance') maintenance++;
      if (c.category === 'wishes') wishes++;
      if (c.highPriority) security++;
    }
    return { maintenance, wishes, broadcasts, security };
  }, [unifiedCards]);

  const handlePressCard = (card: UnifiedNotificationCard) => {
    void impactLight();
    if (!card.read && !card.id.startsWith('broadcast:')) {
      markReadMutation.mutate(card.id);
    }
    if (card.isBroadcast || card.imageUrl || card.category === 'wishes' || card.category === 'maintenance') {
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
    }
  };

  const displayName = user?.fullName || user?.email?.split('@')[0] || 'there';
  const firstName = displayName.split(/\s+/)[0];

  const renderNotificationCard = (card: UnifiedNotificationCard, idx: number, isHigh: boolean) => {
    const icon = iconSpecForCard(card);
    const imgUri = resolveImgUri(card.imageUrl);
    const cardBg = isHigh
      ? theme.bgDangerSoft
      : card.category === 'wishes'
        ? theme.bgVioletSoft
        : theme.bgInfoSoft;

    return (
      <Animated.View
        key={card.id}
        entering={reducedMotion ? undefined : FadeInDown.delay(Math.min(idx, 8) * 45).duration(260)}
        layout={reducedMotion ? undefined : LinearTransition.springify().damping(18)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${card.title}. ${card.body}`}
          onPress={() => handlePressCard(card)}
          style={({ pressed }) => [
            styles.notifCard,
            {
              backgroundColor: cardBg,
              borderColor: theme.border,
              opacity: pressed ? 0.88 : card.read ? 0.86 : 1,
            },
          ]}
        >
          <View style={styles.cardRow}>
            {/* Crisp White Rounded Icon Tile (matches reference) */}
            <View style={[styles.iconTile, { backgroundColor: theme.bgSurface }]}>
              <AppSymbol name={icon.symbol} size={20} color={icon.tint} weight="semibold" />
            </View>

            <View style={styles.cardBody}>
              <View style={styles.cardTitleRow}>
                <View style={styles.titleCluster}>
                  <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1} style={styles.titleShrink}>
                    {card.title}
                  </AppText>
                  {icon.pillLabel ? (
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
            </View>
          </View>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Reference Top Greeting Row */}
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
          {unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications read"
              onPress={() => markAllMutation.mutate()}
              style={({ pressed }) => [
                styles.markAllBtn,
                {
                  backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgBrandSoft,
                },
              ]}
            >
              <AppText variant="micro" color={theme.brandPrimary}>
                Mark read ({unreadCount})
              </AppText>
            </Pressable>
          ) : null}
          <UserAvatar name={displayName} avatarUrl={user?.avatarUrl} size={32} />
        </View>
      </View>

      {/* Reference Segmented Control: Notifications | Insights */}
      <SegmentedControl
        value={mainTab}
        onChange={setMainTab}
        options={[
          { key: 'notifications', label: 'Notifications' },
          { key: 'insights', label: 'Insights' },
        ]}
      />

      <SwipeTabView
        tabs={['notifications', 'insights'] as const}
        value={mainTab}
        onChange={setMainTab}
        style={{ gap: 14 }}
      >
      {mainTab === 'insights' ? (
        <View style={styles.insightsStack}>
          <View style={styles.kpiRow}>
            <AppCard padding={14} style={styles.kpiCard}>
              <AppText variant="h1" color={theme.danger} tabular>
                {insights.security}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                High-Priority
              </AppText>
            </AppCard>
            <AppCard padding={14} style={styles.kpiCard}>
              <AppText variant="h1" color={theme.accentInfo} tabular>
                {unreadCount}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Unread Alerts
              </AppText>
            </AppCard>
          </View>

          <View style={styles.kpiRow}>
            <AppCard padding={14} style={styles.kpiCard}>
              <AppText variant="h1" color={theme.warning} tabular>
                {insights.maintenance}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Maintenance
              </AppText>
            </AppCard>
            <AppCard padding={14} style={styles.kpiCard}>
              <AppText variant="h1" color={theme.accentViolet} tabular>
                {insights.wishes}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Wishes & Greetings
              </AppText>
            </AppCard>
          </View>

          <AppCard padding={16} style={styles.insightSummaryCard}>
            <AppText variant="micro" color={theme.textMuted}>
              DELIVERY SUMMARY
            </AppText>
            <View style={styles.summaryRow}>
              <AppText variant="body" color={theme.textSecondary}>
                Total Feed Items
              </AppText>
              <AppText variant="bodySemiBold" tabular>
                {unifiedCards.length}
              </AppText>
            </View>
            <View style={styles.summaryRow}>
              <AppText variant="body" color={theme.textSecondary}>
                Platform Broadcasts
              </AppText>
              <AppText variant="bodySemiBold" tabular>
                {insights.broadcasts}
              </AppText>
            </View>
          </AppCard>
        </View>
      ) : (
        <>
          {/* Category Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {FILTER_CHIPS.map((chip) => {
              const active = chipFilter === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  onPress={() => {
                    void impactLight();
                    setChipFilter(chip.key);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.accentInfo : theme.bgSurface,
                      borderColor: active ? theme.accentInfo : theme.border,
                    },
                  ]}
                >
                  <AppText
                    variant="micro"
                    color={active ? CallSurfaceTokens.onDark : theme.textSecondary}
                  >
                    {chip.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          {notificationsQuery.isLoading && broadcastsQuery.isLoading ? (
            <EmployeeRowSkeleton count={5} />
          ) : notificationsQuery.isError && broadcastsQuery.isError ? (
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
              title="No Notifications Yet"
              message="Platform broadcasts, scheduled maintenance notices, festive wishes, and workspace alerts appear here."
            />
          ) : (
            <View style={styles.sectionsStack}>
              {highPriorityCards.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <AppText variant="micro" color={theme.textMuted} style={styles.sectionHeader}>
                    HIGH-PRIORITY
                  </AppText>
                  <View style={styles.cardsStack}>
                    {highPriorityCards.map((c, idx) => renderNotificationCard(c, idx, true))}
                  </View>
                </View>
              ) : null}

              {regularCards.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <AppText variant="micro" color={theme.textMuted} style={styles.sectionHeader}>
                    THIS WEEK
                  </AppText>
                  <View style={styles.cardsStack}>
                    {regularCards.map((c, idx) => renderNotificationCard(c, idx, false))}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </>
      )}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
  sectionsStack: {
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeader: {
    letterSpacing: 0.7,
    paddingHorizontal: 2,
  },
  cardsStack: {
    gap: 10,
  },
  notifCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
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
