import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { GroupStackedAvatar, UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const MAX_TARGETS = 20;

interface ForwardRecipient {
  key: string;
  type: 'direct' | 'group';
  threadId: string | null;
  peerUserId?: string | null;
  name: string;
  subtitle: string;
  avatarUrl: string | null;
  isOnline: boolean;
  memberPreviews?: Array<{ userId: string; name: string; avatarUrl: string | null }>;
}

export default function ForwardMessageScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAppStore((s) => s.token);
  const currentUserId = useAppStore((s) => s.user?.id ?? null);
  const { messageId } = useLocalSearchParams<{ messageId: string }>();

  const [tab, setTab] = useState<'direct' | 'group'>('direct');
  const [search, setSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const convQuery = useQuery({
    queryKey: ['chat-conversations', 'all'],
    queryFn: () => chatApi.getConversations({ filter: 'all' }),
    enabled: Boolean(token),
  });

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: Boolean(token),
  });

  const allRecipients = useMemo<ForwardRecipient[]>(() => {
    const convs = convQuery.data || [];
    const items: ForwardRecipient[] = convs.map((c) => ({
      key: `thread:${c.threadId}`,
      type: c.type,
      threadId: c.threadId,
      peerUserId: c.targetUserId ?? null,
      name: c.name,
      subtitle: c.subtitle,
      avatarUrl: c.avatarUrl,
      isOnline: c.isOnline,
      memberPreviews: c.memberPreviews,
    }));

    const existingPeerIds = new Set(
      convs.filter((c) => c.type === 'direct' && c.targetUserId).map((c) => String(c.targetUserId))
    );

    for (const contact of contactsQuery.data || []) {
      if (!contact.userId || contact.hasAccount === false || contact.userId === currentUserId) continue;
      if (existingPeerIds.has(contact.userId)) continue;
      items.push({
        key: `user:${contact.userId}`,
        type: 'direct',
        threadId: null,
        peerUserId: contact.userId,
        name: contact.name,
        subtitle: contact.designation || contact.department || contact.email || 'Colleague',
        avatarUrl: contact.avatarUrl,
        isOnline: contact.isOnline,
      });
    }

    return items;
  }, [convQuery.data, contactsQuery.data, currentUserId]);

  const forwardMutation = useMutation({
    mutationFn: async () => {
      const targetThreadIds: string[] = [];
      for (const key of selectedKeys) {
        const rec = allRecipients.find((r) => r.key === key);
        if (!rec) continue;
        if (rec.threadId) {
          targetThreadIds.push(rec.threadId);
        } else if (rec.peerUserId) {
          const ensured = await chatApi.createDirectConversation(rec.peerUserId);
          if (ensured.threadId) targetThreadIds.push(ensured.threadId);
        }
      }
      if (targetThreadIds.length === 0) {
        throw new Error('Select at least one recipient.');
      }
      return chatApi.forwardBatch(String(messageId || ''), targetThreadIds);
    },
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.back();
    },
    onError: (e) => {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Unable to forward message.');
    },
  });

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecipients.filter((c) => {
      if (c.type !== tab) return false;
      return !q || c.name.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q);
    });
  }, [allRecipients, search, tab]);

  const toggle = (key: string) => {
    void impactLight();
    setSelectedKeys((prev) => {
      if (prev.includes(key)) return prev.filter((x) => x !== key);
      if (prev.length >= MAX_TARGETS) return prev;
      return [...prev, key];
    });
  };

  return (
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: `Forward (${selectedKeys.length}/${MAX_TARGETS})` }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'cancel', icon: 'xmark', accessibilityLabel: 'Cancel', onPress: () => router.back() },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'send',
            title: 'Send',
            accessibilityLabel: 'Forward now',
            disabled: selectedKeys.length === 0 || forwardMutation.isPending,
            onPress: () => forwardMutation.mutate(),
          },
        ]}
      />

      <View collapsable={false} style={styles.pad}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { key: 'direct', label: 'Personal' },
            { key: 'group', label: 'Groups' },
          ]}
        />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search recipients..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
        />
        <View style={styles.rowBetween}>
          <AppText variant="micro" color={theme.textMuted}>
            {`${selectedKeys.length} selected`}
          </AppText>
          <Pressable
            onPress={() =>
              setSelectedKeys(
                selectedKeys.length >= Math.min(list.length, MAX_TARGETS)
                  ? []
                  : list.slice(0, MAX_TARGETS).map((c) => c.key)
              )
            }
          >
            <AppText variant="micro" color={theme.brandPrimary}>
              Select All
            </AppText>
          </Pressable>
        </View>
        {err ? <AppText variant="micro" color={theme.danger}>{err}</AppText> : null}
      </View>

      <SwipeTabView
        tabs={['direct', 'group'] as const}
        value={tab}
        onChange={setTab}
        style={styles.flex}
      >
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.listPad}>
        {convQuery.isLoading && contactsQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : convQuery.isError && contactsQuery.isError ? (
          <ErrorState
            message="Unable to load chat recipients."
            onRetry={() => {
              void convQuery.refetch();
              void contactsQuery.refetch();
            }}
          />
        ) : list.length === 0 ? (
          <EmptyState
            compact
            illustration={tab === 'group' ? 'groups' : 'teams'}
            title={tab === 'group' ? 'No Matching Groups' : 'No Matching Recipients'}
            message="Try a different search keyword or switch tabs."
          />
        ) : (
          list.map((c) => {
          const checked = selectedKeys.includes(c.key);
          return (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityLabel={`Select recipient ${c.name}`}
              onPress={() => toggle(c.key)}
              style={[styles.row, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}
            >
              {c.type === 'group' ? (
                <GroupStackedAvatar groupAvatarUrl={c.avatarUrl} groupName={c.name} memberPreviews={c.memberPreviews} size={42} />
              ) : (
                <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={42} online={c.isOnline} />
              )}
              <View style={styles.flex}>
                <AppText variant="cardTitle" numberOfLines={1}>{c.name}</AppText>
                <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>{c.subtitle}</AppText>
              </View>
              <AppSymbol
                name={checked ? 'checkmark.circle.fill' : 'circle'}
                size={20}
                color={checked ? theme.brandPrimary : theme.textMuted}
              />
            </Pressable>
          );
        })
        )}
        </ScrollView>
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  input: {
    height: 42,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listPad: { paddingTop: 8, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
