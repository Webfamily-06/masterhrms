import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import {
  openAndroidBubbleSettings,
  openAndroidLiveUpdateSettings,
} from '@/services/live-activities';
import { isExpoGo } from '@/services/permissions';
import { registerDevicePushToken } from '@/services/push-notifications';
import { useChatStore } from '@/store/chat-store';
import { Radius } from '@/theme/tokens';
import type { ChatNotificationLevel } from '@/types/chat';
import { notifyError, notifySuccess } from '@/utils/haptics';

const REPORT_REASONS = ['harassment', 'spam', 'inappropriate', 'security', 'other'] as const;

export default function ChatPreferencesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    scope?: string;
    threadId?: string;
    targetUserId?: string;
    targetName?: string;
    targetAvatar?: string;
  }>();

  const isGlobal = params.scope !== 'thread';
  const threadId = params.threadId || '';
  const targetUserId = params.targetUserId || '';
  const targetName = params.targetName || 'Conversation';

  const prefs = useChatStore((s) => s.preferences);
  const blockedUserIds = useChatStore((s) => s.blockedUserIds);
  const isBlocked = Boolean(targetUserId && blockedUserIds.includes(targetUserId));

  const [level, setLevel] = useState<ChatNotificationLevel>('all');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<(typeof REPORT_REASONS)[number]>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const updateGlobal = async (patch: Partial<typeof prefs>) => {
    const optimistic = { ...prefs, ...patch };
    useChatStore.getState().setPreferences(optimistic);
    try {
      const saved = await chatApi.updateUserPreferences(patch);
      useChatStore.getState().setPreferences(saved);
      void notifySuccess();
    } catch (e) {
      useChatStore.getState().setPreferences(prefs);
      void notifyError();
      setStatus(e instanceof Error ? e.message : 'Unable to save preference.');
    }
  };

  const updateThreadPref = async (patch: Parameters<typeof chatApi.updateConversationPreferences>[1], msg: string) => {
    try {
      await chatApi.updateConversationPreferences(threadId, patch);
      void notifySuccess();
      setStatus(msg);
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    } catch (e) {
      void notifyError();
      setStatus(e instanceof Error ? e.message : 'Unable to update conversation.');
    }
  };

  return (
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: isGlobal ? 'Chat Preferences' : 'Conversation Options' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />

      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        {status ? (
          <View style={[styles.banner, { backgroundColor: theme.bgBrandSoft }]}>
            <AppText variant="micro" color={theme.brandPrimary}>{status}</AppText>
          </View>
        ) : null}

        {isGlobal ? (
          <View style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={[styles.row, { borderBottomColor: theme.border }]}>
              <View style={styles.flex}>
                <AppText variant="body">Show Active Status</AppText>
                <AppText variant="micro" color={theme.textMuted}>Let colleagues see when you are online</AppText>
              </View>
              <Switch
                value={prefs.activeStatus}
                onValueChange={(v) => void updateGlobal({ activeStatus: v })}
              />
            </View>
            <View style={[styles.row, { borderBottomColor: theme.border }]}>
              <View style={styles.flex}>
                <AppText variant="body">Message Sounds & Haptics</AppText>
                <AppText variant="micro" color={theme.textMuted}>Subtle alerts for incoming chats</AppText>
              </View>
              <Switch
                value={prefs.notificationSound}
                onValueChange={(v) => void updateGlobal({ notificationSound: v })}
              />
            </View>
            <View style={[styles.row, { borderBottomColor: theme.border }]}>
              <View style={styles.flex}>
                <AppText variant="body">Do Not Disturb</AppText>
                <AppText variant="micro" color={theme.textMuted}>Silence chat & call chimes</AppText>
              </View>
              <Switch
                value={prefs.doNotDisturb}
                onValueChange={(v) => void updateGlobal({ doNotDisturb: v })}
              />
            </View>
            <Pressable
              disabled={busyAction === 'push'}
              onPress={async () => {
                if (busyAction === 'push') return;
                setBusyAction('push');
                try {
                  const res = await registerDevicePushToken({ requestPermissions: true });
                  setStatus(res.registered ? 'Push notifications active on this device.' : `Push status: ${res.reason || 'unavailable'}`);
                  void (res.registered ? notifySuccess() : notifyError());
                } catch (e) {
                  void notifyError();
                  setStatus(e instanceof Error ? e.message : 'Unable to refresh push registration.');
                } finally {
                  setBusyAction(null);
                }
              }}
              style={styles.row}
            >
              <AppText variant="body" color={theme.brandPrimary} style={styles.flex}>
                Refresh Device Push Registration
              </AppText>
              <AppSymbol name="bell.badge" size={18} color={theme.brandPrimary} />
            </Pressable>
            {Platform.OS === 'android' && !isExpoGo() ? (
              <>
                <Pressable
                  onPress={() => void openAndroidLiveUpdateSettings()}
                  style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}
                >
                  <View style={styles.flex}>
                    <AppText variant="body">Live Updates & Live Alerts</AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      Allow promoted status bar chips & capsules
                    </AppText>
                  </View>
                  <AppSymbol name="chevron.right" size={16} color={theme.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => void openAndroidBubbleSettings()}
                  style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}
                >
                  <View style={styles.flex}>
                    <AppText variant="body">Floating Chat Bubbles</AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      Configure Android conversation bubbles
                    </AppText>
                  </View>
                  <AppSymbol name="chevron.right" size={16} color={theme.textMuted} />
                </Pressable>
              </>
            ) : null}
          </View>
        ) : (
          <View style={styles.stack}>
            <View style={[styles.targetHeader, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <UserAvatar name={targetName} avatarUrl={params.targetAvatar} size={46} />
              <View style={styles.flex}>
                <AppText variant="cardTitle">{targetName}</AppText>
                <AppText variant="micro" color={theme.textMuted}>Notifications, tools & privacy</AppText>
              </View>
            </View>

            <AppText variant="micro" color={theme.textMuted}>NOTIFICATION LEVEL</AppText>
            <SegmentedControl
              value={level}
              onChange={(next) => {
                setLevel(next);
                void updateThreadPref({ notificationLevel: next }, `Notifications set to ${next}.`);
              }}
              options={[
                { key: 'all', label: 'All' },
                { key: 'mentions', label: 'Mentions' },
                { key: 'none', label: 'None' },
              ]}
            />

            <AppText variant="micro" color={theme.textMuted}>MUTE DURATION</AppText>
            <View style={styles.chipsRow}>
              {[
                { label: 'Unmute', isMuted: false, hrs: null },
                { label: '1h', isMuted: true, hrs: 1 },
                { label: '8h', isMuted: true, hrs: 8 },
                { label: '24h', isMuted: true, hrs: 24 },
                { label: 'Forever', isMuted: true, hrs: null },
              ].map((m) => (
                <Pressable
                  key={m.label}
                  onPress={() =>
                    void updateThreadPref(
                      { isMuted: m.isMuted, durationHours: m.hrs },
                      m.isMuted ? `Muted (${m.label}).` : 'Unmuted.'
                    )
                  }
                  style={[styles.chip, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  <AppText variant="micro" color={theme.textPrimary}>{m.label}</AppText>
                </Pressable>
              ))}
            </View>

            <View style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <Pressable
                disabled={busyAction === 'pin'}
                onPress={async () => {
                  if (busyAction === 'pin' || !threadId) return;
                  setBusyAction('pin');
                  try {
                    const res = await chatApi.togglePinConversation(threadId);
                    setStatus(res.isPinned ? 'Conversation pinned.' : 'Conversation unpinned.');
                    void notifySuccess();
                    void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
                  } catch (e) {
                    void notifyError();
                    setStatus(e instanceof Error ? e.message : 'Unable to update pin status.');
                  } finally {
                    setBusyAction(null);
                  }
                }}
                style={[styles.row, { borderBottomColor: theme.border, opacity: busyAction === 'pin' ? 0.6 : 1 }]}
              >
                <AppText variant="body" style={styles.flex}>Pin / Unpin Conversation</AppText>
                <AppSymbol name="pin" size={16} color={theme.brandPrimary} />
              </Pressable>
              <Pressable
                onPress={() => void updateThreadPref({ isArchived: true }, 'Conversation archived.')}
                style={[styles.row, { borderBottomColor: theme.border }]}
              >
                <AppText variant="body" style={styles.flex}>Archive Conversation</AppText>
                <AppSymbol name="archivebox" size={16} color={theme.textSecondary} />
              </Pressable>
              <Pressable
                onPress={() => void updateThreadPref({ isRestricted: true }, 'Conversation restricted.')}
                style={[styles.row, { borderBottomColor: theme.border }]}
              >
                <AppText variant="body" style={styles.flex}>Restrict Conversation</AppText>
                <AppSymbol name="hand.raised" size={16} color={theme.warning} />
              </Pressable>
              <Pressable
                onPress={() =>
                  router.replace({ pathname: '/chat/power-tools' as never, params: { tool: 'disappearing', threadId } })
                }
                style={[styles.row, { borderBottomColor: theme.border }]}
              >
                <AppText variant="body" style={styles.flex}>Disappearing Messages</AppText>
                <AppSymbol name="timer" size={16} color={theme.brandPrimary} />
              </Pressable>
              <Pressable
                onPress={() =>
                  router.replace({ pathname: '/chat/power-tools' as never, params: { tool: 'export', threadId } })
                }
                style={[styles.row, { borderBottomColor: targetUserId ? theme.border : 'transparent' }]}
              >
                <AppText variant="body" style={styles.flex}>Export Transcript (.xlsx / .csv / .json)</AppText>
                <ExcelFileIcon size={20} />
              </Pressable>

              {targetUserId ? (
                <>
                  <Pressable
                    disabled={busyAction === 'block'}
                    onPress={async () => {
                      if (busyAction === 'block') return;
                      setBusyAction('block');
                      try {
                        const res = await chatApi.setUserBlocked(targetUserId, !isBlocked);
                        useChatStore.getState().setBlockedUserIds(res.blockedUserIds);
                        setStatus(res.isBlocked ? 'User blocked.' : 'User unblocked.');
                        void notifySuccess();
                      } catch (e) {
                        void notifyError();
                        setStatus(e instanceof Error ? e.message : 'Unable to update block status.');
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    style={[styles.row, { borderBottomColor: theme.border, opacity: busyAction === 'block' ? 0.6 : 1 }]}
                  >
                    <AppText variant="body" color={theme.danger} style={styles.flex}>
                      {isBlocked ? 'Unblock User' : 'Block User'}
                    </AppText>
                    <AppSymbol name="nosign" size={16} color={theme.danger} />
                  </Pressable>
                  <Pressable onPress={() => setReportOpen((v) => !v)} style={styles.row}>
                    <AppText variant="body" color={theme.danger} style={styles.flex}>Report User</AppText>
                    <AppSymbol name="flag" size={16} color={theme.danger} />
                  </Pressable>
                </>
              ) : null}
            </View>

            {reportOpen && targetUserId ? (
              <View style={[styles.reportCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                <View style={styles.chipsRow}>
                  {REPORT_REASONS.map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setReportReason(r)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: reportReason === r ? theme.danger : theme.bgCanvas,
                          borderColor: reportReason === r ? theme.danger : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={reportReason === r ? theme.textOnBrand : theme.textSecondary}>
                        {r}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={reportDetails}
                  onChangeText={setReportDetails}
                  placeholder="Optional details for HR/Admin review..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <Pressable
                  disabled={busyAction === 'report'}
                  onPress={async () => {
                    if (busyAction === 'report') return;
                    setBusyAction('report');
                    try {
                      await chatApi.reportUser(targetUserId, {
                        threadId,
                        reason: reportReason,
                        details: reportDetails.trim() || undefined,
                      });
                      setReportOpen(false);
                      setReportDetails('');
                      setStatus('Report submitted to workspace admins.');
                      void notifySuccess();
                    } catch (e) {
                      void notifyError();
                      setStatus(e instanceof Error ? e.message : 'Unable to submit report.');
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  style={[styles.dangerBtn, { backgroundColor: theme.danger, opacity: busyAction === 'report' ? 0.6 : 1 }]}
                >
                  <AppText variant="captionSemiBold" color={theme.textOnBrand}>Submit Report</AppText>
                </Pressable>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  stack: { gap: 12 },
  banner: { padding: 10, borderRadius: Radius.md },
  targetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reportCard: {
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  input: {
    minHeight: 72,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  dangerBtn: {
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
});
