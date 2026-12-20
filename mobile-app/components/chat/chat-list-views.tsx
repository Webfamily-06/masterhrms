import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { GroupStackedAvatar, UserAvatar } from '@/components/ui/user-avatar';
import { ChatThreadSkeleton, EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import {
  hasChatActionPermission,
  type CallHistoryItem,
  type ChatContact,
  type ChatConversation,
  type ChatGroup,
} from '@/types/chat';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { formatDateLongInTimeZone, formatTimeHm12h, formatTimeShort, resolveEffectiveTimeZone } from '@/utils/calendar';

function formatRelTime(raw?: string | null): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const now = new Date();
  const sameDay = dt.toDateString() === now.toDateString();
  if (sameDay) {
    return dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  const diffDays = Math.floor((now.getTime() - dt.getTime()) / 86400000);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return dt.toLocaleDateString([], { weekday: 'short' });
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '0s';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

// ── 1. CHATS LIST VIEW (Pinned vs People, All / Unread / Archived) ──────────

export function ChatsListView({ search }: { search: string }) {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAppStore((s) => s.token);
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const [filter, setFilter] = useState<'all' | 'unread' | 'archived'>('all');

  const query = useQuery({
    queryKey: ['chat-conversations', filter],
    queryFn: () =>
      chatApi.getConversations({
        filter,
        includeArchived: filter === 'archived',
      }),
    enabled: Boolean(token),
    refetchInterval: connectionStatus === 'connected' ? 15000 : 5000,
  });

  const pinMutation = useMutation({
    mutationFn: (threadId: string) => chatApi.togglePinConversation(threadId),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
    onError: () => {
      void notifyError();
    },
  });

  const items = useMemo(() => {
    const raw = query.data || [];
    const q = search.trim().toLowerCase();
    const filtered = raw.filter((c) => {
      if (filter === 'archived' && !c.isArchived) return false;
      if (filter !== 'archived' && c.isArchived) return false;
      if (filter === 'unread' && c.unreadCount <= 0 && !c.markedUnread) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
      );
    });
    const pinned = filtered.filter((c) => c.isPinned);
    const rest = filtered.filter((c) => !c.isPinned);
    type Row =
      | { kind: 'header'; id: string; title: string }
      | { kind: 'item'; id: string; item: ChatConversation };
    const rows: Row[] = [];
    if (pinned.length > 0) {
      rows.push({ kind: 'header', id: 'hdr-pinned', title: `Pinned (${pinned.length})` });
      pinned.forEach((item) => rows.push({ kind: 'item', id: `p-${item.threadId}`, item }));
    }
    if (rest.length > 0) {
      if (pinned.length > 0) {
        rows.push({ kind: 'header', id: 'hdr-all', title: 'Messages' });
      }
      rest.forEach((item) => rows.push({ kind: 'item', id: item.threadId, item }));
    }
    return rows;
  }, [query.data, search, filter]);

  return (
    <View style={styles.flex}>
      <View style={styles.chipsRow}>
        {(
          [
            ['all', 'All'],
            ['unread', 'Unread'],
            ['archived', 'Archived'],
          ] as const
        ).map(([k, lbl]) => {
          const active = filter === k;
          return (
            <Pressable
              key={k}
              onPress={() => {
                void impactLight();
                setFilter(k);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                  borderColor: active ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                {lbl}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {!token || query.isLoading ? (
        <ChatThreadSkeleton />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Unable to load chats.'}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <FlashList
          data={items}
          keyExtractor={(r) => r.id}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          contentContainerStyle={styles.listPad}
          ListEmptyComponent={
            <EmptyState
              title={filter === 'archived' ? 'No Archived Chats' : 'No Conversations Yet'}
              message="Start a direct chat or group conversation with colleagues."
              actionLabel="New Chat"
              onAction={() => router.push('/chat/new-chat' as never)}
            />
          }
          renderItem={({ item: row }) => {
            if (row.kind === 'header') {
              return (
                <AppText variant="micro" color={theme.textMuted} style={styles.sectionHeader}>
                  {row.title.toUpperCase()}
                </AppText>
              );
            }
            const c = row.item;
            const online =
              c.type === 'direct' && Boolean(c.isOnline || (c.targetUserId && onlineUserIds[c.targetUserId]));
            return (
              <Pressable
                onPress={() => {
                  void impactLight();
                  router.push({
                    pathname: '/chat/[threadId]' as never,
                    params: {
                      threadId: c.threadId,
                      name: c.name,
                      type: c.type,
                      avatarUrl: c.avatarUrl || '',
                      targetUserId: c.targetUserId || '',
                      groupId: c.groupId || '',
                    },
                  });
                }}
                onLongPress={() => {
                  if (!pinMutation.isPending) {
                    pinMutation.mutate(c.threadId);
                  }
                }}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                {c.type === 'group' ? (
                  <GroupStackedAvatar
                    groupAvatarUrl={c.avatarUrl}
                    groupName={c.name}
                    memberPreviews={c.memberPreviews}
                    size={48}
                  />
                ) : (
                  <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={48} online={online} />
                )}

                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <View style={styles.titleWrap}>
                      <AppText variant="cardTitle" numberOfLines={1} style={styles.flexShrink}>
                        {c.name}
                      </AppText>
                      {c.isPinned ? (
                        <AppSymbol name="pin.fill" size={12} color={theme.brandPrimary} />
                      ) : null}
                      {c.isMuted ? (
                        <AppSymbol name="bell.slash" size={12} color={theme.textMuted} />
                      ) : null}
                      {c.isAnnouncementOnly ? (
                        <AppSymbol name="megaphone" size={12} color={theme.accentViolet} />
                      ) : null}
                    </View>
                    <AppText variant="micro" color={c.unreadCount > 0 ? theme.brandPrimary : theme.textMuted}>
                      {formatRelTime(c.lastMessageAt)}
                    </AppText>
                  </View>

                  <View style={styles.rowBottom}>
                    <AppText
                      variant="caption"
                      color={c.unreadCount > 0 ? theme.textPrimary : theme.textSecondary}
                      numberOfLines={1}
                      style={styles.flex}
                    >
                      {c.type === 'group' && c.lastMessageSender
                        ? `${c.lastMessageSender}: ${c.lastMessage}`
                        : c.lastMessage}
                    </AppText>
                    {c.unreadCount > 0 ? (
                      <View style={[styles.unreadPill, { backgroundColor: theme.brandPrimary }]}>
                        <AppText variant="micro" color={theme.textOnBrand} tabular>
                          {c.unreadCount > 99 ? '99+' : c.unreadCount}
                        </AppText>
                      </View>
                    ) : c.markedUnread ? (
                      <View style={[styles.unreadMarker, { backgroundColor: theme.brandPrimary }]} />
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

// ── 2. GROUPS LIST VIEW ─────────────────────────────────────────────────────

export function GroupsListView({ search }: { search: string }) {
  const theme = useAppTheme();
  const router = useRouter();
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const canCreate = hasChatActionPermission(user, 'chat.create_group');

  const query = useQuery({
    queryKey: ['chat-groups', search],
    queryFn: () => chatApi.getGroups({ search: search.trim() || undefined }),
    enabled: Boolean(token),
  });

  const groups: ChatGroup[] = query.data || [];

  return (
    <View style={styles.flex}>
      <View style={styles.actionStrip}>
        {canCreate ? (
          <Pressable
            onPress={() => router.push('/chat/create-group' as never)}
            style={[styles.stripBtn, { backgroundColor: theme.brandPrimary }]}
          >
            <AppSymbol name="person.3.fill" size={15} color={theme.textOnBrand} />
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              New Group
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => router.push({ pathname: '/chat/new-chat' as never, params: { tab: 'invite' } })}
          style={[styles.stripBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}
        >
          <AppSymbol name="link" size={15} color={theme.textPrimary} />
          <AppText variant="captionSemiBold" color={theme.textPrimary}>
            Join via Code
          </AppText>
        </Pressable>
      </View>

      {query.isLoading ? (
        <EmployeeRowSkeleton count={5} />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Unable to load groups.'}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <FlashList
          data={groups}
          keyExtractor={(g) => g.id}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          contentContainerStyle={styles.listPad}
          ListEmptyComponent={
            <EmptyState
              title="No Groups Yet"
              message="Create a custom team group or sync one from your HRMS departments."
              actionLabel={canCreate ? 'Create Group' : undefined}
              onAction={canCreate ? () => router.push('/chat/create-group' as never) : undefined}
            />
          }
          renderItem={({ item: g }) => (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/chat/[threadId]' as never,
                  params: {
                    threadId: g.threadId,
                    name: g.name,
                    type: 'group',
                    avatarUrl: g.avatarUrl || '',
                    groupId: g.id,
                  },
                })
              }
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <GroupStackedAvatar
                groupAvatarUrl={g.avatarUrl}
                groupName={g.name}
                memberPreviews={g.members.slice(0, 2).map((m) => ({ name: m.name, avatarUrl: m.avatarUrl }))}
                size={48}
              />
              <View style={styles.rowBody}>
                <View style={styles.rowTop}>
                  <View style={styles.titleWrap}>
                    <AppText variant="cardTitle" numberOfLines={1} style={styles.flexShrink}>
                      {g.name}
                    </AppText>
                    {g.isAnnouncementOnly ? (
                      <AppSymbol name="megaphone.fill" size={12} color={theme.accentViolet} />
                    ) : null}
                  </View>
                  <AppText variant="micro" color={theme.textMuted}>
                    {`${g.memberCount} members`}
                  </AppText>
                </View>
                <View style={styles.rowBottom}>
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={1} style={styles.flex}>
                    {g.lastMessageSender ? `${g.lastMessageSender}: ${g.lastMessage}` : g.description || g.lastMessage}
                  </AppText>
                  {g.unreadCount > 0 ? (
                    <View style={[styles.unreadPill, { backgroundColor: theme.brandPrimary }]}>
                      <AppText variant="micro" color={theme.textOnBrand} tabular>
                        {g.unreadCount}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

// ── 3. CONTACTS DIRECTORY VIEW ──────────────────────────────────────────────

export function ContactsListView({ search }: { search: string }) {
  const theme = useAppTheme();
  const router = useRouter();
  const token = useAppStore((s) => s.token);
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const [selectedDept, setSelectedDept] = useState<string>('All');

  const query = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: Boolean(token),
  });

  const openDirectMutation = useMutation({
    mutationFn: (contact: ChatContact) => chatApi.createDirectConversation(contact.userId),
    onSuccess: (res, contact) => {
      router.push({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.threadId,
          name: res.name || contact.name,
          type: 'direct',
          avatarUrl: res.avatarUrl || contact.avatarUrl || '',
          targetUserId: res.targetUserId || contact.userId,
        },
      });
    },
  });

  const departments = useMemo(() => {
    const set = new Set<string>(['All']);
    (query.data || []).forEach((c) => {
      if (c.department) set.add(c.department);
    });
    return Array.from(set);
  }, [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data || []).filter((c) => {
      if (selectedDept !== 'All' && c.department !== selectedDept) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.designation.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [query.data, search, selectedDept]);

  return (
    <View style={styles.flex}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.deptChips}
        style={styles.deptScroll}
      >
        {departments.map((dept) => {
          const active = selectedDept === dept;
          return (
            <Pressable
              key={dept}
              onPress={() => setSelectedDept(dept)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                  borderColor: active ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                {dept}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {query.isLoading ? (
        <EmployeeRowSkeleton count={6} />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Unable to load contacts.'}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <FlashList
          data={filtered}
          keyExtractor={(c) => c.userId || c.id}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          contentContainerStyle={styles.listPad}
          ListEmptyComponent={
            <EmptyState
              title="No Colleagues Found"
              message="Try clearing your department or search filter."
            />
          }
          renderItem={({ item: c }) => {
            const online = Boolean(c.isOnline || onlineUserIds[c.userId]);
            return (
              <Pressable
                onPress={() => openDirectMutation.mutate(c)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={46} online={online} />
                <View style={styles.rowBody}>
                  <AppText variant="cardTitle" numberOfLines={1}>
                    {c.name}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                    {[c.designation, c.department].filter(Boolean).join(' · ') || c.email}
                  </AppText>
                </View>
                <View style={styles.contactActions}>
                  <Pressable
                    accessibilityLabel={`Voice call ${c.name}`}
                    onPress={() =>
                      router.push({
                        pathname: '/chat/pre-call' as never,
                        params: {
                          targetUserId: c.userId,
                          targetName: c.name,
                          targetAvatar: c.avatarUrl || '',
                          callType: 'audio',
                          threadId: c.threadId || '',
                        },
                      })
                    }
                    style={[styles.iconCircle, { backgroundColor: theme.bgSurfaceAlt }]}
                  >
                    <AppSymbol name="phone.fill" size={16} color={theme.brandPrimary} />
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Video call ${c.name}`}
                    onPress={() =>
                      router.push({
                        pathname: '/chat/pre-call' as never,
                        params: {
                          targetUserId: c.userId,
                          targetName: c.name,
                          targetAvatar: c.avatarUrl || '',
                          callType: 'video',
                          threadId: c.threadId || '',
                        },
                      })
                    }
                    style={[styles.iconCircle, { backgroundColor: theme.bgSurfaceAlt }]}
                  >
                    <AppSymbol name="video.fill" size={16} color={theme.brandPrimary} />
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

// ── 4. CALL LOGS & UPCOMING MEETINGS VIEW ───────────────────────────────────

export function CallsListView({ search }: { search: string }) {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const tenant = useAppStore((s) => s.tenant);
  const token = useAppStore((s) => s.token);
  const orgTimeZone = resolveEffectiveTimeZone(tenant?.timezone);
  const [typeFilter, setTypeFilter] = useState<'all' | 'audio' | 'video'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'missed'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailCall, setDetailCall] = useState<CallHistoryItem | null>(null);

  const callsQuery = useQuery({
    queryKey: ['chat-calls', typeFilter, statusFilter, search],
    queryFn: () =>
      chatApi.getCallHistory({
        callType: typeFilter,
        status: statusFilter,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(token),
  });

  const upcomingQuery = useQuery({
    queryKey: ['chat-upcoming-meetings'],
    queryFn: () => chatApi.getUpcomingMeetings(),
    enabled: Boolean(token),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => chatApi.deleteCallHistory(id),
    onSuccess: () => {
      setDetailCall(null);
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-calls'] });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => chatApi.bulkDeleteCallHistory(ids),
    onSuccess: () => {
      setSelectedIds([]);
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-calls'] });
    },
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const calls = callsQuery.data?.calls || [];
  const upcoming = upcomingQuery.data || [];

  return (
    <View style={styles.flex}>
      {/* Upcoming Meetings Sync Bar */}
      <View style={[styles.meetingsBar, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.rowTop}>
          <View style={styles.titleWrap}>
            <AppSymbol name="calendar.badge.clock" size={16} color={theme.brandPrimary} />
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              {`Upcoming Meetings (${upcoming.length})`}
            </AppText>
          </View>
          <Pressable
            onPress={() =>
              router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'schedule-meeting' } })
            }
          >
            <AppText variant="micro" color={theme.brandPrimary}>
              + Schedule
            </AppText>
          </Pressable>
        </View>
        {upcoming.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.upcomingStrip}>
            {upcoming.slice(0, 5).map((m) => {
              const rec = m as unknown as Record<string, unknown>;
              const tz = resolveEffectiveTimeZone(typeof rec.timezone === 'string' ? rec.timezone : orgTimeZone, orgTimeZone);
              const rawStart = typeof m.startTime === 'string' ? m.startTime : '';
              const dateLabel = rawStart
                ? formatDateLongInTimeZone(rawStart, tz) || m.meetingDate
                : m.meetingDate;
              const timeLabel = rawStart
                ? formatTimeShort(rawStart, tz) || formatTimeHm12h(rawStart)
                : '';
              return (
                <View key={m.id} style={[styles.meetingPill, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                  <UserAvatar name={m.organizerName} avatarUrl={m.organizerAvatar} size={28} />
                  <View style={styles.flexShrink}>
                    <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                      {m.title}
                    </AppText>
                    <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
                      {[dateLabel, timeLabel].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Filters & Bulk Delete */}
      <View style={styles.chipsRow}>
        {(['all', 'audio', 'video'] as const).map((t) => {
          const active = typeFilter === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTypeFilter(t)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                  borderColor: active ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                {t === 'all' ? 'All' : t === 'audio' ? 'Voice' : 'Video'}
              </AppText>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setStatusFilter((s) => (s === 'missed' ? 'all' : 'missed'))}
          style={[
            styles.chip,
            {
              backgroundColor: statusFilter === 'missed' ? theme.danger : theme.bgSurface,
              borderColor: statusFilter === 'missed' ? theme.danger : theme.border,
            },
          ]}
        >
          <AppText variant="micro" color={statusFilter === 'missed' ? theme.textOnBrand : theme.textSecondary}>
            Missed
          </AppText>
        </Pressable>
        {selectedIds.length > 0 ? (
          <Pressable
            onPress={() => bulkDeleteMutation.mutate(selectedIds)}
            style={[styles.chip, { backgroundColor: theme.danger, borderColor: theme.danger }]}
          >
            <AppText variant="micro" color={theme.textOnBrand}>
              {`Delete (${selectedIds.length})`}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {detailCall ? (
        <View style={[styles.detailCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowTop}>
            <View style={styles.titleWrap}>
              <UserAvatar name={detailCall.contactName} avatarUrl={detailCall.contactAvatarUrl} size={42} />
              <View>
                <AppText variant="cardTitle">{detailCall.contactName}</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  {`${detailCall.callType.toUpperCase()} · ${detailCall.status} · ${formatDuration(detailCall.durationSeconds)}`}
                </AppText>
              </View>
            </View>
            <Pressable onPress={() => setDetailCall(null)}>
              <AppSymbol name="xmark.circle.fill" size={20} color={theme.textMuted} />
            </Pressable>
          </View>
          <View style={styles.actionStrip}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/chat/pre-call' as never,
                  params: {
                    targetUserId: detailCall.contactId || '',
                    targetName: detailCall.contactName,
                    targetAvatar: detailCall.contactAvatarUrl || '',
                    callType: detailCall.callType,
                    threadId: detailCall.threadId || '',
                  },
                })
              }
              style={[styles.stripBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppSymbol name={detailCall.callType === 'video' ? 'video.fill' : 'phone.fill'} size={14} color={theme.textOnBrand} />
              <AppText variant="micro" color={theme.textOnBrand}>Call Back</AppText>
            </Pressable>
            <Pressable
              onPress={() => deleteMutation.mutate(detailCall.id)}
              style={[styles.stripBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="trash" size={14} color={theme.danger} />
              <AppText variant="micro" color={theme.danger}>Remove</AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {callsQuery.isLoading ? (
        <EmployeeRowSkeleton count={5} />
      ) : callsQuery.isError ? (
        <ErrorState
          message={callsQuery.error instanceof Error ? callsQuery.error.message : 'Unable to load call history.'}
          onRetry={() => void callsQuery.refetch()}
        />
      ) : (
        <FlashList
          data={calls}
          keyExtractor={(item) => item.id}
          refreshing={callsQuery.isRefetching}
          onRefresh={() => void callsQuery.refetch()}
          contentContainerStyle={styles.listPad}
          ListEmptyComponent={
            <EmptyState
              title="No Call History"
              message="Voice and video calls with your team will be logged here."
            />
          }
          renderItem={({ item }) => {
            const missed = item.status.toLowerCase().includes('miss') || item.status.toLowerCase().includes('reject');
            const selected = selectedIds.includes(item.id);
            return (
              <Pressable
                onPress={() => (selectedIds.length > 0 ? toggleSelect(item.id) : setDetailCall(item))}
                onLongPress={() => toggleSelect(item.id)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: selected
                      ? theme.bgInfoSoft
                      : pressed
                        ? theme.bgSurfaceAlt
                        : theme.bgSurface,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <UserAvatar
                  name={item.contactName}
                  avatarUrl={item.contactAvatarUrl}
                  isGroup={item.isGroupCall}
                  size={44}
                />
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <AppText variant="cardTitle" color={missed ? theme.danger : theme.textPrimary} numberOfLines={1} style={styles.flexShrink}>
                      {item.contactName}
                    </AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {formatRelTime(item.startedAt)}
                    </AppText>
                  </View>
                  <View style={styles.rowBottom}>
                    <AppSymbol
                      name={
                        item.direction === 'incoming'
                          ? 'phone.arrow.down.left'
                          : 'phone.arrow.up.right'
                      }
                      size={12}
                      color={missed ? theme.danger : theme.success}
                    />
                    <AppText variant="caption" color={theme.textSecondary} style={styles.flex} numberOfLines={1}>
                      {`${item.callType === 'video' ? 'Video' : 'Voice'} · ${item.status}${item.durationSeconds > 0 ? ` · ${formatDuration(item.durationSeconds)}` : ''}`}
                    </AppText>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/chat/pre-call' as never,
                          params: {
                            targetUserId: item.contactId || '',
                            targetName: item.contactName,
                            targetAvatar: item.contactAvatarUrl || '',
                            callType: item.callType,
                            threadId: item.threadId || '',
                            groupId: item.groupId || '',
                          },
                        })
                      }
                      style={[styles.iconCircle, { backgroundColor: theme.bgSurfaceAlt }]}
                    >
                      <AppSymbol
                        name={item.callType === 'video' ? 'video.fill' : 'phone.fill'}
                        size={15}
                        color={theme.brandPrimary}
                      />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  deptScroll: { maxHeight: 44, marginBottom: 6 },
  deptChips: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionStrip: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  stripBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  listPad: { paddingBottom: 32 },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { flex: 1, gap: 3, minWidth: 0 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadMarker: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  contactActions: { flexDirection: 'row', gap: 8 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meetingsBar: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  upcomingStrip: { gap: 8 },
  meetingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 210,
  },
  detailCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
});
