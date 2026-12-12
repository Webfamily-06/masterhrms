import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { Radius } from '@/theme/tokens';
import { hasChatActionPermission, type ChatContact } from '@/types/chat';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function NewChatScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const onlineUserIds = useChatStore((s) => s.onlineUserIds);
  const params = useLocalSearchParams<{ tab?: string }>();

  const [tab, setTab] = useState<'direct' | 'invite'>(params.tab === 'invite' ? 'invite' : 'direct');
  const [search, setSearch] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
  });

  const startDirectMutation = useMutation({
    mutationFn: (c: ChatContact) => chatApi.createDirectConversation(c.userId),
    onSuccess: (res, c) => {
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.replace({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.threadId,
          name: res.name || c.name,
          type: 'direct',
          avatarUrl: res.avatarUrl || c.avatarUrl || '',
          targetUserId: res.targetUserId || c.userId,
        },
      });
    },
    onError: (e) => {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Unable to start conversation.');
    },
  });

  const joinInviteMutation = useMutation({
    mutationFn: (code: string) => chatApi.joinGroupByInvite(code),
    onSuccess: (res) => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.replace({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.group.threadId,
          name: res.group.name,
          type: 'group',
          avatarUrl: res.group.avatarUrl || '',
          groupId: res.group.id,
        },
      });
    },
    onError: (e) => {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Invalid or expired invite code.');
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (contactsQuery.data || []).filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.designation.toLowerCase().includes(q)
    );
  }, [contactsQuery.data, search]);

  const canCreateGroup = hasChatActionPermission(user, 'chat.create_group');

  return (
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'New Conversation' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />
      {canCreateGroup ? (
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'create-group',
              icon: 'person.3.fill',
              accessibilityLabel: 'Create group',
              onPress: () => router.replace('/chat/create-group' as never),
            },
          ]}
        />
      ) : null}

      <View collapsable={false} style={styles.pad}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { key: 'direct', label: 'Direct Chat' },
            { key: 'invite', label: 'Join via Code' },
          ]}
        />
        {err ? <AppText variant="micro" color={theme.danger}>{err}</AppText> : null}
        {tab === 'direct' ? (
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search colleagues..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
        ) : null}
      </View>

      <SwipeTabView
        tabs={['direct', 'invite'] as const}
        value={tab}
        onChange={setTab}
        style={styles.flex}
      >
      {tab === 'direct' ? (
        contactsQuery.isLoading ? (
          <View style={styles.listPad}>
            <EmployeeRowSkeleton count={5} />
          </View>
        ) : contactsQuery.isError ? (
          <View style={styles.listPad}>
            <ErrorState
              message="Unable to load colleagues directory."
              onRetry={() => void contactsQuery.refetch()}
            />
          </View>
        ) : (
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.listPad}
            keyboardShouldPersistTaps="handled"
          >
            {filtered.length === 0 ? (
              <EmptyState title="No Colleagues Found" message="Try another search query." />
            ) : (
              filtered.map((c) => (
                <Pressable
                  key={c.userId || c.id}
                  onPress={() => startDirectMutation.mutate(c)}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <UserAvatar
                    name={c.name}
                    avatarUrl={c.avatarUrl}
                    size={44}
                    online={Boolean(c.isOnline || onlineUserIds[c.userId])}
                  />
                  <View style={styles.flex}>
                    <AppText variant="cardTitle">{c.name}</AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {[c.designation, c.department].filter(Boolean).join(' · ') || c.email}
                    </AppText>
                  </View>
                  <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
                </Pressable>
              ))
            )}
            <KeyboardInsetSpacer />
          </ScrollView>
        )
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.pad, styles.inviteWrap]}
          keyboardShouldPersistTaps="handled"
        >
          <AppText variant="caption" color={theme.textSecondary}>
            Paste a workspace group invite token shared by a group admin.
          </AppText>
          <TextInput
            value={inviteCode}
            onChangeText={setInviteCode}
            placeholder="Invite token or code..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            returnKeyType="done"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <Pressable
            disabled={!inviteCode.trim() || joinInviteMutation.isPending}
            onPress={() => joinInviteMutation.mutate(inviteCode.trim())}
            style={[
              styles.primaryBtn,
              { backgroundColor: theme.brandPrimary, opacity: !inviteCode.trim() ? 0.5 : 1 },
            ]}
          >
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              {joinInviteMutation.isPending ? 'Joining...' : 'Join Group'}
            </AppText>
          </Pressable>
          <KeyboardInsetSpacer />
        </ScrollView>
      )}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  listPad: { paddingTop: 10, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inviteWrap: { paddingTop: 16 },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: Radius.md,
  },
});
