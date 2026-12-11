import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import {
  ActiveDirectCallView,
  ActiveGroupMeetingView,
} from '@/components/calling/active-call-views';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import {
  dismissOngoingCallNotification,
  presentOngoingCallNotification,
} from '@/services/push-notifications';
import { webrtcEngine, type WebRtcMediaStreamLike } from '@/services/webrtc-engine';
import { useChatStore } from '@/store/chat-store';
import { CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight, notifySuccess } from '@/utils/haptics';

function RemoteAudioElement({ stream }: { stream: WebRtcMediaStreamLike }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !audioRef.current) return;
    if (audioRef.current.srcObject !== (stream as unknown as MediaStream)) {
      audioRef.current.srcObject = stream as unknown as MediaStream;
    }
    audioRef.current.muted = false;
    void audioRef.current.play?.().catch(() => {});
  }, [stream]);

  if (Platform.OS !== 'web') return null;
  return React.createElement('audio', {
    ref: audioRef,
    autoPlay: true,
    playsInline: true,
    style: { display: 'none' },
  });
}

function ActiveCallAudioMount() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return webrtcEngine.subscribeStreams(() => setTick((t) => t + 1));
  }, []);

  if (Platform.OS !== 'web') return null;
  const entries = Array.from(webrtcEngine.getRemoteStreams().entries());
  if (entries.length === 0) return null;

  return (
    <View style={styles.hiddenAudioMount} pointerEvents="none">
      {entries.map(([peerId, stream]) => (
        <RemoteAudioElement key={peerId} stream={stream} />
      ))}
    </View>
  );
}

export function GlobalCallOverlay() {
  const theme = useAppTheme();
  const router = useRouter();
  const incomingCall = useChatStore((s) => s.incomingCall);
  const activeCall = useChatStore((s) => s.activeCall);
  const activeGroupMeeting = useChatStore((s) => s.activeGroupMeeting);
  const callMinimized = useChatStore((s) => s.callMinimized);
  const busyNotice = useChatStore((s) => s.busyNotice);
  const callWaitingNotice = useChatStore((s) => s.callWaitingNotice);
  const postCallSummary = useChatStore((s) => s.postCallSummary);
  const inAppNotification = useChatStore((s) => s.inAppNotification);
  const dnd = useChatStore((s) => s.preferences.doNotDisturb);

  const [ringSecs, setRingSecs] = useState(60);

  // Draggable PiP offset
  const pipX = useSharedValue(0);
  const pipY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const pipPan = Gesture.Pan()
    .onStart(() => {
      startX.value = pipX.value;
      startY.value = pipY.value;
    })
    .onUpdate((e) => {
      pipX.value = startX.value + e.translationX;
      pipY.value = startY.value + e.translationY;
    });

  const pipStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pipX.value }, { translateY: pipY.value }],
  }));

  // Incoming call 60s countdown + gentle haptic ring pulse
  useEffect(() => {
    if (!incomingCall) return;
    setRingSecs(60);
    const interval = setInterval(() => {
      if (!dnd) void impactLight();
      setRingSecs((prev) => {
        if (prev <= 1) {
          useChatStore.getState().setIncomingCall(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [incomingCall, dnd]);

  // Auto-dismiss busy notice after 4.5s
  useEffect(() => {
    if (!busyNotice) return;
    const t = setTimeout(() => useChatStore.getState().setBusyNotice(null), 4500);
    return () => clearTimeout(t);
  }, [busyNotice]);

  // Auto-dismiss in-app chat message notification banner after 4.5s
  useEffect(() => {
    if (!inAppNotification) return;
    const t = setTimeout(() => useChatStore.getState().setInAppNotification(null), 4500);
    return () => clearTimeout(t);
  }, [inAppNotification]);

  // Keep active call reachable outside the app via ongoing OS notification when backgrounded on native
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const hasOngoing = Boolean(activeCall || activeGroupMeeting);
    if (!hasOngoing) {
      void dismissOngoingCallNotification();
      return;
    }
    const sub = AppState.addEventListener('change', (state) => {
      const store = useChatStore.getState();
      const curCall = store.activeCall;
      const curMeet = store.activeGroupMeeting;
      if (state === 'background' || state === 'inactive') {
        if (curCall) {
          void presentOngoingCallNotification({
            callId: curCall.callId,
            name: curCall.targetName,
            callType: curCall.callType,
          });
        } else if (curMeet) {
          void presentOngoingCallNotification({
            callId: curMeet.callId,
            name: curMeet.groupName,
            callType: curMeet.callType,
          });
        }
      } else if (state === 'active' && !store.callMinimized) {
        void dismissOngoingCallNotification();
      }
    });
    return () => sub.remove();
  }, [activeCall, activeGroupMeeting]);

  if (
    !incomingCall &&
    !activeCall &&
    !activeGroupMeeting &&
    !busyNotice &&
    !callWaitingNotice &&
    !postCallSummary &&
    !inAppNotification
  ) {
    return null;
  }

  return (
    <View style={styles.root} pointerEvents="box-none">
      {/* 0. In-App Floating Chat Message Notification Banner */}
      {inAppNotification && !incomingCall && !activeCall && !activeGroupMeeting ? (
        <View style={[styles.floatingNotice, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <Pressable
            onPress={() => {
              const tid = inAppNotification.threadId;
              useChatStore.getState().setInAppNotification(null);
              router.push(`/chat/${encodeURIComponent(tid)}` as never);
            }}
            style={styles.pipMain}
          >
            <UserAvatar
              name={inAppNotification.senderName}
              avatarUrl={inAppNotification.senderAvatar}
              size={38}
            />
            <View style={styles.flex}>
              <AppText variant="captionSemiBold" numberOfLines={1}>
                {inAppNotification.senderName}
              </AppText>
              <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                {inAppNotification.body}
              </AppText>
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Dismiss notification"
            onPress={() => useChatStore.getState().setInAppNotification(null)}
            hitSlop={8}
          >
            <AppSymbol name="xmark.circle.fill" size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      ) : null}
      {/* Persistent Remote Audio Playback Mount (stays active in Voice, Video, Screen Share & Minimized PiP) */}
      {(activeCall || activeGroupMeeting) ? <ActiveCallAudioMount /> : null}

      {/* 1. Full-Screen Incoming Call */}
      {incomingCall ? (
        <View style={styles.incomingFull}>
          <View style={styles.incomingCenter}>
            <View style={styles.ringHalo}>
              <UserAvatar
                name={incomingCall.isGroupCall ? incomingCall.groupName || 'Group' : incomingCall.callerName}
                avatarUrl={incomingCall.isGroupCall ? incomingCall.groupAvatarUrl || incomingCall.callerAvatar : incomingCall.callerAvatar}
                isGroup={incomingCall.isGroupCall}
                size={112}
              />
            </View>
            <AppText variant="heading" color={CallSurfaceTokens.onDark}>
              {incomingCall.isGroupCall ? incomingCall.groupName || 'Group Meeting' : incomingCall.callerName}
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.78)">
              {`${incomingCall.isGroupCall ? `${incomingCall.callerName} invited you · ` : ''}Incoming ${incomingCall.callType === 'video' ? 'Video' : 'Voice'} Call · ${ringSecs}s`}
            </AppText>
          </View>

          <View style={styles.incomingActions}>
            <Pressable
              accessibilityLabel="Decline call"
              onPress={() => void webrtcEngine.rejectIncomingCall(incomingCall)}
              style={[styles.answerBtn, { backgroundColor: '#E11D48' }]}
            >
              <AppSymbol name="phone.down.fill" size={26} color={CallSurfaceTokens.onDark} />
              <AppText variant="micro" color={CallSurfaceTokens.onDark}>Decline</AppText>
            </Pressable>
            <Pressable
              accessibilityLabel="Accept call"
              onPress={() => void webrtcEngine.acceptIncomingCall(incomingCall)}
              style={[styles.answerBtn, { backgroundColor: '#16A34A' }]}
            >
              <AppSymbol
                name={incomingCall.callType === 'video' ? 'video.fill' : 'phone.fill'}
                size={26}
                color={CallSurfaceTokens.onDark}
              />
              <AppText variant="micro" color={CallSurfaceTokens.onDark}>Accept</AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* 2. Full-Screen Active 1:1 Call or Group Meeting */}
      {activeCall && !callMinimized ? <ActiveDirectCallView call={activeCall} /> : null}
      {activeGroupMeeting && !callMinimized ? <ActiveGroupMeetingView meeting={activeGroupMeeting} /> : null}

      {/* 3. Draggable Minimized Floating Mini Call PiP Widget */}
      {(activeCall || activeGroupMeeting) && callMinimized ? (
        <GestureDetector gesture={pipPan}>
          <Animated.View style={[styles.pipCard, pipStyle]}>
            <Pressable
              onPress={() => {
                useChatStore.getState().setCallMinimized(false);
                void dismissOngoingCallNotification();
              }}
              style={styles.pipMain}
            >
              <UserAvatar
                name={activeCall ? activeCall.targetName : activeGroupMeeting?.groupName || 'Meeting'}
                avatarUrl={activeCall ? activeCall.targetAvatar : activeGroupMeeting?.groupAvatarUrl || null}
                isGroup={Boolean(activeGroupMeeting)}
                size={38}
              />
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                  {activeCall ? activeCall.targetName : activeGroupMeeting?.groupName}
                </AppText>
                <AppText variant="micro" color="#86EFAC">
                  Tap to return to call
                </AppText>
              </View>
            </Pressable>
            <Pressable
              onPress={() => webrtcEngine.toggleMute()}
              style={styles.pipBtn}
            >
              <AppSymbol
                name={(activeCall?.isMuted || activeGroupMeeting?.isMuted) ? 'mic.slash' : 'mic.fill'}
                size={16}
                color={CallSurfaceTokens.onDark}
              />
            </Pressable>
            <Pressable
              onPress={() =>
                activeCall ? void webrtcEngine.hangupDirectCall() : void webrtcEngine.leaveGroupMeeting(false)
              }
              style={[styles.pipBtn, { backgroundColor: '#E11D48' }]}
            >
              <AppSymbol name="phone.down.fill" size={16} color={CallSurfaceTokens.onDark} />
            </Pressable>
          </Animated.View>
        </GestureDetector>
      ) : null}

      {/* 4. Non-Destructive Call Waiting Notice WITH Avatar */}
      {callWaitingNotice ? (
        <View style={[styles.floatingNotice, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <UserAvatar name={callWaitingNotice.requestedByName} avatarUrl={callWaitingNotice.requestedByAvatar} size={38} />
          <View style={styles.flex}>
            <AppText variant="captionSemiBold">{`${callWaitingNotice.requestedByName} is calling`}</AppText>
            <AppText variant="micro" color={theme.textMuted}>You are currently on another call</AppText>
          </View>
          {callWaitingNotice.threadId ? (
            <Pressable
              onPress={async () => {
                await chatApi.sendMessage({
                  threadId: callWaitingNotice.threadId!,
                  content: "I'm currently on another call — I'll call you right back.",
                }).catch(() => {});
                void notifySuccess();
                useChatStore.getState().setCallWaitingNotice(null);
              }}
              style={[styles.quickBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppText variant="micro" color={theme.textOnBrand}>Quick Note</AppText>
            </Pressable>
          ) : null}
          <Pressable onPress={() => useChatStore.getState().setCallWaitingNotice(null)}>
            <AppSymbol name="xmark.circle.fill" size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {/* 5. Busy Notice WITH Avatar */}
      {busyNotice ? (
        <View style={[styles.floatingNotice, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <UserAvatar name={busyNotice.targetName} avatarUrl={busyNotice.targetAvatar} size={38} />
          <View style={styles.flex}>
            <AppText variant="captionSemiBold">{`${busyNotice.targetName} is busy`}</AppText>
            <AppText variant="micro" color={theme.textMuted}>{busyNotice.reason || 'On another call'}</AppText>
          </View>
          <Pressable onPress={() => useChatStore.getState().setBusyNotice(null)}>
            <AppSymbol name="xmark.circle.fill" size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {/* 6. Post-Call Summary Card WITH Avatar */}
      {postCallSummary ? (
        <View style={styles.summaryBackdrop}>
          <View style={[styles.summaryCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <UserAvatar name={postCallSummary.name} avatarUrl={postCallSummary.avatarUrl} size={64} />
            <AppText variant="cardTitle">{postCallSummary.name}</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {`${postCallSummary.callType.toUpperCase()} call ${postCallSummary.status} · ${postCallSummary.durationSeconds}s`}
            </AppText>
            <Pressable
              onPress={() => useChatStore.getState().setPostCallSummary(null)}
              style={[styles.doneBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppText variant="captionSemiBold" color={theme.textOnBrand}>Done</AppText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 100 },
  hiddenAudioMount: { width: 0, height: 0, overflow: 'hidden' },
  flex: { flex: 1 },
  incomingFull: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#14151F',
    justifyContent: 'space-between',
    paddingVertical: 72,
    paddingHorizontal: 28,
    zIndex: 120,
  },
  incomingCenter: { alignItems: 'center', gap: 14, marginTop: 40 },
  ringHalo: {
    padding: 16,
    borderRadius: 76,
    backgroundColor: 'rgba(108, 97, 254, 0.25)',
  },
  incomingActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  answerBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pipCard: {
    position: 'absolute',
    top: 64,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1F222B',
    padding: 10,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    zIndex: 110,
  },
  pipMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pipBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingNotice: {
    position: 'absolute',
    top: 64,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 115,
  },
  quickBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
  },
  summaryBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 115,
  },
  summaryCard: {
    width: '100%',
    maxWidth: 320,
    padding: 22,
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  doneBtn: {
    marginTop: 6,
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: Radius.full,
  },
});
