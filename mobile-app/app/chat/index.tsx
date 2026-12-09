import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  CallsListView,
  ChatsListView,
  ContactsListView,
  GroupsListView,
} from '@/components/chat/chat-list-views';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { canUseChatWorkspace } from '@/types/chat';
import { Radius } from '@/theme/tokens';
import { extractAvatarUrl } from '@/utils/media-url';

type ChatHubMode = 'chats' | 'groups' | 'contacts' | 'calls';

export default function ChatHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: string;
    threadId?: string;
    callId?: string;
  }>();
  const user = useAppStore((s) => s.user);
  const unreadTotal = useChatStore((s) => s.unreadTotal);
  const connectionStatus = useChatStore((s) => s.connectionStatus);

  const initialMode: ChatHubMode =
    params.mode === 'groups' || params.mode === 'contacts' || params.mode === 'calls'
      ? params.mode
      : 'chats';
  const [mode, setMode] = useState<ChatHubMode>(initialMode);
  const [search, setSearch] = useState('');

  // Deep-link threadId redirect
  useEffect(() => {
    if (params.threadId && typeof params.threadId === 'string' && params.threadId.trim()) {
      router.push({
        pathname: '/chat/[threadId]' as never,
        params: { threadId: params.threadId.trim() },
      });
    }
  }, [params.threadId, router]);

  // Deep-link callId pending-call recovery
  useEffect(() => {
    if (!params.callId) return;
    void chatApi
      .getPendingCalls()
      .then((pending) => {
        const d = (pending.hasPendingGroupCall ? pending.groupCallData : pending.data) as
          | Record<string, unknown>
          | undefined;
        if (d && typeof d.callId === 'string') {
          useChatStore.getState().setIncomingCall({
            callId: d.callId,
            callType: String(d.callType || 'audio').toLowerCase() === 'video' ? 'video' : 'audio',
            isGroupCall: Boolean(pending.hasPendingGroupCall || d.groupId),
            callerId: String(d.callerId || ''),
            callerName: String(d.callerName || d.groupName || 'Colleague'),
            callerAvatar: extractAvatarUrl(d),
            groupId: typeof d.groupId === 'string' ? d.groupId : null,
            groupName: typeof d.groupName === 'string' ? d.groupName : null,
            groupAvatarUrl: typeof d.groupAvatarUrl === 'string' ? d.groupAvatarUrl : null,
            threadId: typeof d.threadId === 'string' ? d.threadId : null,
            receivedAt: Date.now(),
          });
        }
      })
      .catch(() => {});
  }, [params.callId]);

  if (user && !canUseChatWorkspace(user)) {
    return <Redirect href={'/(tabs)/home' as never} />;
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Chat', headerLargeTitleEnabled: false }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'search',
            icon: 'magnifyingglass',
            accessibilityLabel: 'Global chat search',
            onPress: () =>
              router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'search' } }),
          },
          {
            key: 'starred',
            icon: 'star',
            accessibilityLabel: 'Starred messages',
            onPress: () =>
              router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'starred' } }),
          },
          {
            key: 'prefs',
            icon: 'slider.horizontal.3',
            accessibilityLabel: 'Chat preferences',
            onPress: () =>
              router.push({ pathname: '/chat/preferences' as never, params: { scope: 'global' } }),
          },
          {
            key: 'new',
            icon: 'square.and.pencil',
            accessibilityLabel: 'New chat or group',
            onPress: () => router.push('/chat/new-chat' as never),
          },
        ]}
      />

      <View style={styles.topSection}>
        <View style={styles.hubActionBar}>
          <View style={[styles.searchBar, styles.flex, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={
                mode === 'contacts'
                  ? 'Search colleagues...'
                  : mode === 'calls'
                    ? 'Search calls...'
                    : mode === 'groups'
                      ? 'Search groups...'
                      : 'Search chats...'
              }
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              style={[styles.searchInput, { color: theme.textPrimary }]}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch('')} accessibilityLabel="Clear search">
                <AppSymbol name="xmark.circle.fill" size={16} color={theme.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Starred messages"
            onPress={() =>
              router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'starred' } })
            }
            style={[styles.hubIconBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="star" size={17} color={theme.warning} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chat preferences"
            onPress={() =>
              router.push({ pathname: '/chat/preferences' as never, params: { scope: 'global' } })
            }
            style={[styles.hubIconBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="slider.horizontal.3" size={17} color={theme.textPrimary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New chat or group"
            onPress={() => router.push('/chat/new-chat' as never)}
            style={[styles.hubIconBtn, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }]}
          >
            <AppSymbol name="plus" size={18} color={theme.textOnBrand} />
          </Pressable>
        </View>

        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { key: 'chats', label: 'Chats', count: unreadTotal },
            { key: 'groups', label: 'Groups' },
            { key: 'contacts', label: 'Contacts' },
            { key: 'calls', label: 'Calls' },
          ]}
        />

        {connectionStatus === 'reconnecting' ? (
          <View style={[styles.connBanner, { backgroundColor: theme.bgWarningSoft }]}>
            <AppSymbol name="wifi.exclamationmark" size={13} color={theme.warning} />
            <AppText variant="micro" color={theme.warning}>
              Reconnecting realtime sync...
            </AppText>
          </View>
        ) : null}
      </View>

      {mode === 'chats' ? <ChatsListView search={search} /> : null}
      {mode === 'groups' ? <GroupsListView search={search} /> : null}
      {mode === 'contacts' ? <ContactsListView search={search} /> : null}
      {mode === 'calls' ? <CallsListView search={search} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 10,
  },
  hubActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hubIconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, height: '100%' },
  connBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
});
