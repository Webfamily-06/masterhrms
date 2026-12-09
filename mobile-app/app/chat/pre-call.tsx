import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { isWebRtcAvailable, webrtcEngine } from '@/services/webrtc-engine';
import { Radius } from '@/theme/tokens';
import type { CallType } from '@/types/chat';
import { impactLight } from '@/utils/haptics';

export default function PreCallSetupScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    targetUserId?: string;
    targetName?: string;
    targetAvatar?: string;
    callType?: string;
    threadId?: string;
    groupId?: string;
  }>();

  const initialType: CallType = params.callType === 'video' ? 'video' : 'audio';
  const [callType, setCallType] = useState<CallType>(initialType);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(initialType === 'video');
  const [starting, setStarting] = useState(false);

  const isGroup = Boolean(params.groupId);
  const name = params.targetName || (isGroup ? 'Group Meeting' : 'Colleague');
  const avatar = params.targetAvatar || null;

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    void impactLight();
    router.back();
    if (isGroup && params.groupId) {
      await webrtcEngine.startGroupMeeting({
        groupId: params.groupId,
        groupName: name,
        groupAvatarUrl: avatar,
        callType,
      });
    } else if (params.targetUserId) {
      await webrtcEngine.startDirectCall({
        targetUserId: params.targetUserId,
        targetName: name,
        targetAvatar: avatar,
        callType,
        threadId: params.threadId || null,
      });
    }
    if (!micEnabled) webrtcEngine.toggleMute();
    if (callType === 'video' && !camEnabled) webrtcEngine.toggleCamera();
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: isGroup ? 'Start Group Meeting' : 'Ready to Call' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'cancel', icon: 'xmark', accessibilityLabel: 'Cancel', onPress: () => router.back() },
        ]}
      />

      <View style={styles.center}>
        <View style={[styles.avatarRing, { backgroundColor: theme.bgBrandSoft }]}>
          <UserAvatar name={name} avatarUrl={avatar} isGroup={isGroup} size={96} />
        </View>
        <AppText variant="heading">{name}</AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          {`${callType === 'video' ? 'HD Video Call' : 'Voice Call'} · Encrypted WebRTC`}
        </AppText>

        {!isWebRtcAvailable() ? (
          <View style={[styles.notice, { backgroundColor: theme.bgWarningSoft }]}>
            <AppText variant="micro" color={theme.warning}>
              Native audio/video streams require an EAS Development Build (signaling will still connect).
            </AppText>
          </View>
        ) : null}

        <View style={styles.toggleRow}>
          <Pressable
            onPress={() => setCallType('audio')}
            style={[
              styles.modePill,
              {
                backgroundColor: callType === 'audio' ? theme.brandPrimary : theme.bgSurface,
                borderColor: callType === 'audio' ? theme.brandPrimary : theme.border,
              },
            ]}
          >
            <AppSymbol name="phone.fill" size={15} color={callType === 'audio' ? theme.textOnBrand : theme.textSecondary} />
            <AppText variant="captionSemiBold" color={callType === 'audio' ? theme.textOnBrand : theme.textSecondary}>
              Voice
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              setCallType('video');
              setCamEnabled(true);
            }}
            style={[
              styles.modePill,
              {
                backgroundColor: callType === 'video' ? theme.brandPrimary : theme.bgSurface,
                borderColor: callType === 'video' ? theme.brandPrimary : theme.border,
              },
            ]}
          >
            <AppSymbol name="video.fill" size={15} color={callType === 'video' ? theme.textOnBrand : theme.textSecondary} />
            <AppText variant="captionSemiBold" color={callType === 'video' ? theme.textOnBrand : theme.textSecondary}>
              Video
            </AppText>
          </Pressable>
        </View>

        <View style={styles.toggleRow}>
          <Pressable
            onPress={() => setMicEnabled((v) => !v)}
            style={[styles.deviceBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name={micEnabled ? 'mic.fill' : 'mic.slash'} size={20} color={micEnabled ? theme.brandPrimary : theme.danger} />
            <AppText variant="micro" color={theme.textSecondary}>{micEnabled ? 'Mic On' : 'Muted'}</AppText>
          </Pressable>
          {callType === 'video' ? (
            <Pressable
              onPress={() => setCamEnabled((v) => !v)}
              style={[styles.deviceBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
            >
              <AppSymbol name={camEnabled ? 'video.fill' : 'video.slash'} size={20} color={camEnabled ? theme.brandPrimary : theme.danger} />
              <AppText variant="micro" color={theme.textSecondary}>{camEnabled ? 'Cam On' : 'Cam Off'}</AppText>
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => void handleStart()}
          disabled={starting}
          style={[styles.startBtn, { backgroundColor: theme.brandPrimary }]}
        >
          <AppSymbol name={callType === 'video' ? 'video.fill' : 'phone.fill'} size={18} color={theme.textOnBrand} />
          <AppText variant="bodySemiBold" color={theme.textOnBrand}>
            {starting ? 'Connecting...' : isGroup ? 'Start Meeting' : 'Start Call'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  avatarRing: { padding: 12, borderRadius: 64 },
  notice: { padding: 10, borderRadius: Radius.md },
  toggleRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  deviceBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 84,
    paddingVertical: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 5,
  },
  startBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    paddingVertical: 15,
    borderRadius: Radius.full,
  },
});
