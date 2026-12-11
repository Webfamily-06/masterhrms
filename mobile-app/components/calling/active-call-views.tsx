import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { chatApi } from '@/services/chat-api';
import {
  enterAndroidCallPipMode,
  presentOngoingCallNotification,
} from '@/services/push-notifications';
import {
  getWebRtcBindings,
  isWebRtcAvailable,
  webrtcEngine,
  type WebRtcMediaStreamLike,
} from '@/services/webrtc-engine';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { CallSurfaceTokens } from '@/theme/tokens';
import { Radius } from '@/theme/tokens';
import type { CallSessionState, GroupMeetingState } from '@/types/chat';
import { impactLight, notifySuccess } from '@/utils/haptics';

function formatTimer(startedAt: number | null): string {
  if (!startedAt) return 'Ringing...';
  const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export function StreamVideoSurface({
  stream,
  mirror,
  muted = true,
  objectFit = 'cover',
  zOrder = 0,
  fallbackName,
  fallbackAvatar,
  avatarSize = 96,
  onVideoElement,
}: {
  stream: WebRtcMediaStreamLike | null | undefined;
  mirror?: boolean;
  muted?: boolean;
  objectFit?: 'cover' | 'contain';
  zOrder?: number;
  fallbackName: string;
  fallbackAvatar: string | null;
  avatarSize?: number;
  onVideoElement?: (el: HTMLVideoElement | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bindings = getWebRtcBindings();
  const RTCView = bindings?.RTCView;
  const videoTracks = stream?.getVideoTracks?.() || [];
  const hasLiveVideoTrack = videoTracks.some(
    (t) => t.readyState !== 'ended' && t.enabled !== false
  );

  const assignVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      onVideoElement?.(el);
    },
    [onVideoElement]
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || !videoRef.current) return;
    if (stream && hasLiveVideoTrack) {
      if (videoRef.current.srcObject !== (stream as unknown as MediaStream)) {
        videoRef.current.srcObject = stream as unknown as MediaStream;
      }
      void videoRef.current.play?.().catch(() => {});
    } else {
      videoRef.current.srcObject = null;
    }
  }, [stream, hasLiveVideoTrack]);

  if (Platform.OS === 'web' && stream && hasLiveVideoTrack) {
    return (
      <View style={styles.avatarStage}>
        {React.createElement('video', {
          ref: assignVideoRef,
          autoPlay: true,
          playsInline: true,
          muted: Boolean(muted),
          style: {
            width: '100%',
            height: '100%',
            objectFit,
            backgroundColor: '#11131A',
            transform: mirror ? 'scaleX(-1)' : undefined,
          },
        })}
      </View>
    );
  }

  const url = stream?.toURL?.();
  const activeVideoTrackId = videoTracks.find((t) => t.readyState !== 'ended' && t.enabled !== false)?.id || '';
  if (RTCView && url && hasLiveVideoTrack) {
    return (
      <RTCView
        key={`${url}:${activeVideoTrackId}`}
        streamURL={url}
        style={StyleSheet.absoluteFill}
        objectFit={objectFit}
        mirror={mirror}
        zOrder={zOrder}
      />
    );
  }

  return (
    <View style={styles.avatarStage}>
      <UserAvatar name={fallbackName} avatarUrl={fallbackAvatar} size={avatarSize} />
    </View>
  );
}

/**
 * Draggable floating PiP video window that can be freely moved to any corner/edge
 * and snaps cleanly to the nearest left or right edge on release.
 */
function DraggableCallPip({
  stream,
  mirror,
  label,
  fallbackName,
  fallbackAvatar,
  onSwapPress,
}: {
  stream: WebRtcMediaStreamLike | null | undefined;
  mirror?: boolean;
  label: string;
  fallbackName: string;
  fallbackAvatar: string | null;
  onSwapPress?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const pipWidth = Math.min(116, Math.max(96, Math.round(width * 0.27)));
  const pipHeight = Math.round(pipWidth * 1.38);
  const margin = 14;
  const topBound = 104;
  const bottomBound = Math.max(topBound + 40, height - 134 - pipHeight);

  const initialX = Math.max(margin, width - pipWidth - margin);
  const initialY = bottomBound;

  const posX = useSharedValue(initialX);
  const posY = useSharedValue(initialY);
  const startX = useSharedValue(initialX);
  const startY = useSharedValue(initialY);
  const initializedRef = useRef(false);

  // Re-clamp cleanly on viewport resize / orientation change
  useEffect(() => {
    const maxX = Math.max(margin, width - pipWidth - margin);
    const maxY = Math.max(topBound, height - 134 - pipHeight);
    if (!initializedRef.current) {
      initializedRef.current = true;
      posX.value = maxX;
      posY.value = maxY;
      return;
    }
    posX.value = Math.min(maxX, Math.max(margin, posX.value));
    posY.value = Math.min(maxY, Math.max(topBound, posY.value));
  }, [width, height, pipWidth, pipHeight, posX, posY]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(4)
        .onStart(() => {
          startX.value = posX.value;
          startY.value = posY.value;
        })
        .onUpdate((e) => {
          const maxX = Math.max(margin, width - pipWidth - margin);
          const maxY = Math.max(topBound, height - 134 - pipHeight);
          posX.value = Math.min(maxX, Math.max(margin, startX.value + e.translationX));
          posY.value = Math.min(maxY, Math.max(topBound, startY.value + e.translationY));
        })
        .onEnd(() => {
          const maxX = Math.max(margin, width - pipWidth - margin);
          const maxY = Math.max(topBound, height - 134 - pipHeight);
          const midX = (width - pipWidth) / 2;
          const targetX = posX.value < midX ? margin : maxX;
          const targetY = Math.min(maxY, Math.max(topBound, posY.value));
          posX.value = withSpring(targetX, { damping: 20, stiffness: 260 });
          posY.value = withSpring(targetY, { damping: 20, stiffness: 260 });
        }),
    [width, height, pipWidth, pipHeight, posX, posY, startX, startY]
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: posX.value }, { translateY: posY.value }],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        testID="call-draggable-pip"
        accessibilityLabel={`Movable video tile for ${label}. Drag to any corner or tap to swap.`}
        style={[
          styles.draggablePip,
          { width: pipWidth, height: pipHeight },
          animatedStyle,
        ]}
      >
        <Pressable
          onPress={onSwapPress}
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={`Swap ${label} video`}
        >
          <StreamVideoSurface
            stream={stream}
            mirror={mirror}
            muted
            zOrder={1}
            fallbackName={fallbackName}
            fallbackAvatar={fallbackAvatar}
            avatarSize={44}
          />
          <View style={styles.pipLabelPill}>
            <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1}>
              {label}
            </AppText>
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function ControlBtn({
  icon,
  label,
  active,
  danger,
  badgeCount,
  onPress,
}: {
  icon: AppSymbolName;
  label: string;
  active?: boolean;
  danger?: boolean;
  badgeCount?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        void impactLight();
        onPress();
      }}
      style={styles.ctrlItem}
    >
      <View
        style={[
          styles.ctrlCircle,
          {
            backgroundColor: danger
              ? '#E11D48'
              : active
                ? '#6C61FE'
                : 'rgba(255,255,255,0.14)',
          },
        ]}
      >
        <AppSymbol name={icon} size={20} color={CallSurfaceTokens.onDark} />
        {badgeCount && badgeCount > 0 ? (
          <View style={styles.ctrlBadge}>
            <AppText variant="micro" color={CallSurfaceTokens.onDark}>
              {badgeCount > 9 ? '9+' : String(badgeCount)}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="micro" color="rgba(255,255,255,0.85)" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Ephemeral In-Call Team Chat drawer — scoped strictly to the active call session.
 * Synced in real time with Webapp & Mobile peers via POST /api/calls/:callId/chat,
 * and automatically cleared when the call ends.
 */
function InCallTeamChatDrawer({ onClose }: { onClose: () => void }) {
  const messages = useChatStore((s) => s.inCallMessages);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvt, (e) => {
      const h = e.endCoordinates?.height || 0;
      setKeyboardHeight(h);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const s2 = Keyboard.addListener(hideEvt, () => {
      setKeyboardHeight(0);
    });
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [messages.length]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setText('');
    try {
      await webrtcEngine.sendInCallChatMessage(trimmed);
    } finally {
      setSending(false);
    }
  };

  const bottomOffset =
    keyboardHeight > 0
      ? keyboardHeight + 10
      : Math.max(insets.bottom + 94, 108);
  const sheetMaxHeight = Math.max(
    185,
    Math.min(380, windowHeight - bottomOffset - insets.top - 64)
  );
  const listMaxHeight = Math.max(76, sheetMaxHeight - 134);

  return (
    <View style={[styles.roomChatOverlay, { bottom: bottomOffset }]}>
      <View style={[styles.roomChatSheet, { maxHeight: sheetMaxHeight }]}>
        <View style={styles.inviteHeader}>
          <View>
            <AppText variant="cardTitle" color={CallSurfaceTokens.onDark}>
              Team Chat (In Call)
            </AppText>
            <AppText variant="micro" color="rgba(255,255,255,0.62)">
              Temporary chat · Clears automatically when call ends
            </AppText>
          </View>
          <Pressable
            accessibilityLabel="Close in-call chat"
            onPress={() => {
              Keyboard.dismiss();
              onClose();
            }}
            hitSlop={10}
          >
            <AppSymbol name="xmark.circle.fill" size={24} color="rgba(255,255,255,0.75)" />
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          style={[styles.roomChatList, { maxHeight: listMaxHeight }]}
          contentContainerStyle={styles.roomChatListContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {messages.length === 0 ? (
            <View style={styles.roomChatEmpty}>
              <AppSymbol name="bubble.left.and.bubble.right" size={28} color="rgba(255,255,255,0.35)" filled />
              <AppText variant="caption" color="rgba(255,255,255,0.65)" style={styles.roomChatEmptyText}>
                No in-call messages yet. Send a quick note to everyone on this call.
              </AppText>
            </View>
          ) : (
            messages.map((m) => {
              const dt = new Date(m.createdAt);
              const timeStr = Number.isNaN(dt.getTime())
                ? ''
                : dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              return (
                <View
                  key={m.id}
                  style={[styles.roomMsgRow, m.mine && styles.roomMsgRowMine]}
                >
                  {!m.mine ? (
                    <UserAvatar name={m.senderName} avatarUrl={m.senderAvatar} size={28} />
                  ) : null}
                  <View
                    style={[
                      styles.roomMsgBubble,
                      m.mine ? styles.roomMsgBubbleMine : styles.roomMsgBubbleOther,
                    ]}
                  >
                    {!m.mine ? (
                      <AppText variant="micro" color="#93C5FD" numberOfLines={1}>
                        {m.senderName}
                      </AppText>
                    ) : null}
                    <AppText variant="caption" color={CallSurfaceTokens.onDark}>
                      {m.content}
                    </AppText>
                    {timeStr ? (
                      <AppText variant="micro" color="rgba(255,255,255,0.52)" style={styles.roomMsgTime}>
                        {timeStr}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        <View style={styles.roomComposerRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message call participants..."
            placeholderTextColor="rgba(255,255,255,0.45)"
            style={styles.roomInput}
            returnKeyType="send"
            autoCapitalize="sentences"
            onSubmitEditing={() => void handleSend()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send in-call message"
            disabled={!text.trim() || sending}
            onPress={() => void handleSend()}
            style={[styles.roomSendBtn, (!text.trim() || sending) && styles.disabledRow]}
          >
            <AppSymbol name="paperplane.fill" size={16} color={CallSurfaceTokens.onDark} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

async function triggerOutsideAppMinimize(
  videoEl: HTMLVideoElement | null,
  meta: { callId: string; name: string; callType: 'audio' | 'video' }
) {
  // On Web: open real OS-level floating Picture-in-Picture window when video is playing
  if (Platform.OS === 'web') {
    try {
      const doc = globalThis.document as unknown as {
        pictureInPictureEnabled?: boolean;
        pictureInPictureElement?: unknown;
      } | undefined;
      const vid = videoEl as unknown as {
        readyState?: number;
        requestPictureInPicture?: () => Promise<unknown>;
      } | null;
      if (
        doc?.pictureInPictureEnabled &&
        !doc.pictureInPictureElement &&
        vid?.requestPictureInPicture &&
        (vid.readyState ?? 0) >= 1
      ) {
        await vid.requestPictureInPicture();
      }
    } catch {
      // Browser PiP optional; in-app floating PiP still engages below
    }
  } else {
    // On Native Android: enter real OS-level Picture-in-Picture for active calls + keep sticky ongoing notification
    await presentOngoingCallNotification(meta);
    if (Platform.OS === 'android') {
      const enteredPip = await enterAndroidCallPipMode();
      if (enteredPip) {
        return;
      }
    }
  }
  useChatStore.getState().setCallMinimized(true);
}

// ── 1. ACTIVE 1:1 / MULTI-PARTICIPANT VOICE & VIDEO CALL VIEW ───────────────

export function ActiveDirectCallView({ call }: { call: CallSessionState }) {
  const user = useAppStore((s) => s.user);
  const inCallChatOpen = useChatStore((s) => s.inCallChatOpen);
  const inCallChatUnread = useChatStore((s) => s.inCallChatUnread);
  const setInCallChatOpen = useChatStore((s) => s.setInCallChatOpen);
  const { width, height } = useWindowDimensions();
  const [, setTick] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [fallbackDismissed, setFallbackDismissed] = useState(false);
  const [swappedStage, setSwappedStage] = useState(false);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: true,
    staleTime: 60_000,
  });

  useEffect(() => {
    const unsub = webrtcEngine.subscribeStreams(() => setTick((t) => t + 1));
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  // Reset manual stage swap whenever screen-sharing state changes
  useEffect(() => {
    setSwappedStage(false);
  }, [call.isScreenSharing, call.remoteScreenSharing]);

  const remoteStreams = webrtcEngine.getRemoteStreams();
  const remoteStream = remoteStreams.get(call.targetUserId) || null;
  const localStream = webrtcEngine.getLocalStream();
  const screenStream = webrtcEngine.getScreenStream();

  const isAnyScreenShare = Boolean(call.isScreenSharing || call.remoteScreenSharing);
  const isVideo = call.callType === 'video' || isAnyScreenShare;
  const hasMultiPeers = call.extraPeers.length > 0;
  const showGridLayout = hasMultiPeers && !isAnyScreenShare;

  // Determine main stage & floating PiP streams for 1:1 / screen-share layout
  const defaultStageStream = call.isScreenSharing && screenStream ? screenStream : remoteStream;
  const defaultPipStream = call.isScreenSharing ? remoteStream : localStream;

  const stageStream = swappedStage && !isAnyScreenShare ? defaultPipStream : defaultStageStream;
  const pipStream = swappedStage && !isAnyScreenShare ? defaultStageStream : defaultPipStream;
  const stageMirror = swappedStage && !isAnyScreenShare ? call.isFrontCamera : false;
  const pipMirror = call.isScreenSharing ? false : swappedStage ? false : call.isFrontCamera;
  const pipLabel = call.isScreenSharing
    ? call.targetName
    : swappedStage
      ? call.targetName
      : 'You';
  const pipFallbackName = call.isScreenSharing
    ? call.targetName
    : swappedStage
      ? call.targetName
      : user?.fullName || 'You';
  const pipFallbackAvatar = call.isScreenSharing
    ? call.targetAvatar
    : swappedStage
      ? call.targetAvatar
      : user?.avatarUrl || null;

  const showFloatingPip =
    !showGridLayout &&
    !isAnyScreenShare &&
    call.callType === 'video' &&
    !call.isCameraOff;

  // All participants shown in the clean strip BELOW the 50% screen-share canvas (matching Webapp flow)
  const screenShareParticipants = useMemo(() => {
    if (!isAnyScreenShare) return [];
    return [
      {
        userId: call.targetUserId,
        name: call.targetName,
        avatarUrl: call.targetAvatar,
        stream: call.remoteScreenSharing ? null : remoteStream,
        mirror: false,
        isMuted: false,
        statusLabel: call.remoteScreenSharing ? 'Presenting' : 'In Call',
      },
      ...call.extraPeers.map((peer) => ({
        userId: peer.userId,
        name: peer.name,
        avatarUrl: peer.avatarUrl,
        stream: remoteStreams.get(peer.userId) || null,
        mirror: false,
        isMuted: peer.isMuted,
        statusLabel: peer.status === 'joined' ? 'In Call' : 'Invited',
      })),
      {
        userId: user?.id || 'self',
        name: `${user?.fullName || 'You'} (You)`,
        avatarUrl: user?.avatarUrl || null,
        stream: call.isCameraOff ? null : localStream,
        mirror: call.isFrontCamera,
        isMuted: call.isMuted,
        statusLabel: call.isScreenSharing ? 'Presenting' : 'You',
      },
    ];
  }, [
    isAnyScreenShare,
    call.targetUserId,
    call.targetName,
    call.targetAvatar,
    call.remoteScreenSharing,
    call.extraPeers,
    call.isCameraOff,
    call.isFrontCamera,
    call.isMuted,
    call.isScreenSharing,
    remoteStream,
    remoteStreams,
    localStream,
    user?.id,
    user?.fullName,
    user?.avatarUrl,
  ]);

  const handleToggleScreenShare = async () => {
    setNotice(null);
    const res = await webrtcEngine.toggleScreenShare();
    if (res.error) {
      setNotice(res.error);
    }
  };

  // Responsive multi-participant grid tiles when 3+ participants are in call (and not screen-sharing)
  const gridTiles = useMemo(() => {
    if (!showGridLayout) return [];
    return [
      {
        userId: call.targetUserId,
        name: call.targetName,
        avatarUrl: call.targetAvatar,
        stream: remoteStream,
        mirror: false,
        statusLabel: 'Joined',
        isMuted: false,
        isActiveCamera: call.callType === 'video',
      },
      ...call.extraPeers.map((peer) => ({
        userId: peer.userId,
        name: peer.name,
        avatarUrl: peer.avatarUrl,
        stream: remoteStreams.get(peer.userId) || null,
        mirror: false,
        statusLabel: peer.status === 'joined' ? 'Joined' : 'Invited',
        isMuted: peer.isMuted,
        isActiveCamera: !peer.isCameraOff,
      })),
      {
        userId: user?.id || 'self',
        name: `${user?.fullName || 'You'} (You)`,
        avatarUrl: user?.avatarUrl || null,
        stream: call.isCameraOff ? null : localStream,
        mirror: call.isFrontCamera,
        statusLabel: 'You',
        isMuted: call.isMuted,
        isActiveCamera: !call.isCameraOff,
      },
    ];
  }, [
    showGridLayout,
    call.targetUserId,
    call.targetName,
    call.targetAvatar,
    call.callType,
    call.extraPeers,
    call.isCameraOff,
    call.isFrontCamera,
    call.isMuted,
    remoteStream,
    remoteStreams,
    localStream,
    user?.id,
    user?.fullName,
    user?.avatarUrl,
  ]);

  const gridMetrics = useMemo(() => {
    const count = Math.max(1, gridTiles.length);
    const cols = width >= 760 ? Math.min(3, count) : count >= 2 ? 2 : 1;
    const rows = Math.ceil(count / cols);
    const horizontalPad = 12;
    const gap = 10;
    const usableW = Math.max(240, width - horizontalPad * 2 - gap * (cols - 1));
    const usableH = Math.max(260, height - 220 - gap * (rows - 1));
    const tileW = Math.floor(usableW / cols);
    const tileH = Math.max(150, Math.min(320, Math.floor(usableH / rows)));
    return { cols, tileW, tileH };
  }, [gridTiles.length, width, height]);

  const headerSubtitle = [
    formatTimer(call.startedAt),
    call.isScreenSharing
      ? 'Sharing screen'
      : call.remoteScreenSharing
        ? `${call.remoteScreenShareName || 'Colleague'} sharing`
        : null,
    call.rttMs ? `${call.rttMs}ms` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.fullStage}>
      {/* Full-bleed Background Video Stage (1:1 Video ONLY when NOT screen-sharing) */}
      {!showGridLayout && !isAnyScreenShare && isVideo ? (
        <StreamVideoSurface
          stream={stageStream}
          mirror={stageMirror}
          muted
          objectFit="cover"
          zOrder={0}
          fallbackName={swappedStage ? user?.fullName || 'You' : call.targetName}
          fallbackAvatar={swappedStage ? user?.avatarUrl || null : call.targetAvatar}
          avatarSize={112}
          onVideoElement={(el) => {
            stageVideoRef.current = el;
          }}
        />
      ) : null}

      {/* Top Overlay Header (always at top in Voice, Video, Screen Share & Grid modes) */}
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Minimize call"
          onPress={() =>
            void triggerOutsideAppMinimize(stageVideoRef.current, {
              callId: call.callId,
              name: call.targetName,
              callType: call.callType,
            })
          }
          style={styles.topPill}
        >
          <AppSymbol name="pip.enter" size={16} color={CallSurfaceTokens.onDark} />
          <AppText variant="micro" color={CallSurfaceTokens.onDark}>
            Minimize
          </AppText>
        </Pressable>

        <View style={styles.topCenter}>
          <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
            {call.extraPeers.length > 0
              ? `${call.targetName} + ${call.extraPeers.length}`
              : call.targetName}
          </AppText>
          <AppText variant="micro" color="rgba(255,255,255,0.75)" tabular numberOfLines={1}>
            {headerSubtitle}
          </AppText>
        </View>

        <View style={styles.topRightRow}>
          {call.callType === 'video' && !call.isCameraOff && !call.isScreenSharing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Flip camera"
              onPress={() => {
                void impactLight();
                webrtcEngine.flipCamera();
              }}
              style={styles.topIconCircle}
            >
              <AppSymbol name="camera.rotate" size={16} color={CallSurfaceTokens.onDark} />
            </Pressable>
          ) : null}
          <View
            style={[
              styles.qualityDot,
              {
                backgroundColor:
                  call.networkQuality === 'excellent'
                    ? '#22C55E'
                    : call.networkQuality === 'good'
                      ? '#F59E0B'
                      : '#E11D48',
              },
            ]}
          />
        </View>
      </View>

      {/* Center Stage: 50% Screen-Share Split Layout OR Responsive Multi-Peer Grid OR Voice Center */}
      {isAnyScreenShare ? (
        <View style={styles.screenShareSplitRoot}>
          {/* Presenter Header Banner */}
          <View style={styles.presenterBar}>
            <View style={styles.presenterBadge}>
              <AppSymbol name="rectangle.on.rectangle" size={13} color={CallSurfaceTokens.onDark} />
              <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                {call.isScreenSharing
                  ? 'You are presenting your screen'
                  : `${call.remoteScreenShareName || call.targetName} is presenting`}
              </AppText>
            </View>
            {call.isScreenSharing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Stop screen sharing"
                onPress={() => void handleToggleScreenShare()}
                style={styles.stopSharePill}
              >
                <AppSymbol name="stop.fill" size={13} color={CallSurfaceTokens.onDark} />
                <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                  Stop
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {/* TOP ~50% SCREEN SHARE CANVAS */}
          <View
            testID="mobile-screen-share-canvas"
            style={[
              styles.screenShareCanvas,
              { height: Math.max(220, Math.round((height - 235) * 0.54)) },
            ]}
          >
            <StreamVideoSurface
              stream={call.isScreenSharing ? screenStream : remoteStream}
              mirror={false}
              muted
              objectFit="contain"
              zOrder={0}
              fallbackName={call.isScreenSharing ? user?.fullName || 'You' : call.remoteScreenShareName || call.targetName}
              fallbackAvatar={call.isScreenSharing ? user?.avatarUrl || null : call.targetAvatar}
              avatarSize={72}
              onVideoElement={(el) => {
                stageVideoRef.current = el;
              }}
            />
            <View style={styles.liveShareTag}>
              <View style={styles.liveShareDot} />
              <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                Live Screen
              </AppText>
            </View>
          </View>

          {/* BOTTOM PARTICIPANTS GRID DIRECTLY BELOW SHARED SCREEN */}
          <ScrollView
            style={styles.belowShareScroll}
            contentContainerStyle={styles.belowShareGrid}
            showsVerticalScrollIndicator={false}
          >
            {screenShareParticipants.map((p) => {
              const pCols = screenShareParticipants.length >= 2 ? 2 : 1;
              const pTileW = Math.floor((width - 24 - 10 * (pCols - 1)) / pCols);
              return (
                <View
                  key={p.userId}
                  style={[
                    styles.belowShareTile,
                    { width: pTileW, height: Math.max(116, Math.round((height - 245) * 0.34)) },
                  ]}
                >
                  <StreamVideoSurface
                    stream={p.stream}
                    mirror={p.mirror}
                    muted
                    zOrder={1}
                    fallbackName={p.name}
                    fallbackAvatar={p.avatarUrl}
                    avatarSize={46}
                  />
                  <View style={styles.tileLabelBar}>
                    <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1} style={styles.flex}>
                      {p.name}
                    </AppText>
                    {p.isMuted ? <AppSymbol name="mic.slash" size={11} color="#FCA5A5" /> : null}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : showGridLayout ? (
        <View style={styles.gridStageWrap}>
          <ScrollView
            contentContainerStyle={styles.responsiveGrid}
            showsVerticalScrollIndicator={false}
          >
            {gridTiles.map((tile, idx) => {
              const isOddLast =
                gridMetrics.cols === 2 &&
                gridTiles.length % 2 === 1 &&
                idx === gridTiles.length - 1;
              const tileWidth = isOddLast
                ? Math.min(width - 24, gridMetrics.tileW * 2 + 10)
                : gridMetrics.tileW;
              return (
                <View
                  key={tile.userId}
                  testID={`call-grid-tile-${tile.userId}`}
                  style={[
                    styles.gridTileCard,
                    { width: tileWidth, height: gridMetrics.tileH },
                  ]}
                >
                  <StreamVideoSurface
                    stream={tile.isActiveCamera ? tile.stream : null}
                    mirror={tile.mirror}
                    muted
                    fallbackName={tile.name}
                    fallbackAvatar={tile.avatarUrl}
                    avatarSize={64}
                    onVideoElement={idx === 0 ? (el) => { stageVideoRef.current = el; } : undefined}
                  />
                  <View style={styles.tileLabelBar}>
                    <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1} style={styles.flex}>
                      {tile.name}
                    </AppText>
                    <View
                      style={[
                        styles.statusChip,
                        {
                          backgroundColor:
                            tile.statusLabel === 'Invited'
                              ? 'rgba(245,158,11,0.28)'
                              : 'rgba(34,197,94,0.28)',
                        },
                      ]}
                    >
                      <AppText
                        variant="micro"
                        color={tile.statusLabel === 'Invited' ? '#FDE68A' : '#86EFAC'}
                      >
                        {tile.statusLabel}
                      </AppText>
                    </View>
                    {tile.isMuted ? (
                      <AppSymbol name="mic.slash" size={12} color="#FCA5A5" />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : !isVideo ? (
        <View style={styles.voiceCenter}>
          <View style={styles.pulseOuter}>
            <UserAvatar name={call.targetName} avatarUrl={call.targetAvatar} size={118} />
          </View>
          <AppText variant="heading" color={CallSurfaceTokens.onDark}>
            {call.targetName}
          </AppText>
          <AppText variant="caption" color="rgba(255,255,255,0.75)" tabular>
            {call.status === 'reconnecting'
              ? `Reconnecting (${call.reconnectingCountdown ?? 30}s)...`
              : call.remoteOnHold
                ? 'On Hold by colleague'
                : call.isOnHold
                  ? 'Call on Hold'
                  : formatTimer(call.startedAt)}
          </AppText>
          {user ? (
            <View style={styles.selfBadge}>
              <UserAvatar name={user.fullName || 'You'} avatarUrl={user.avatarUrl} size={28} />
              <AppText variant="micro" color="rgba(255,255,255,0.8)">
                You
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {!isWebRtcAvailable() && !fallbackDismissed ? (
        <View style={styles.fallbackBanner}>
          <AppSymbol name="info.circle" size={16} color="#FDE68A" filled />
          <AppText variant="micro" color="#FEF3C7" style={styles.fallbackBannerText}>
            Expo Go preview: install the Master HRMS native APK for live camera, mic &amp; screen share.
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notice"
            onPress={() => setFallbackDismissed(true)}
            hitSlop={8}
          >
            <AppSymbol name="xmark" size={14} color="#FDE68A" />
          </Pressable>
        </View>
      ) : null}

      {notice ? (
        <View style={styles.noticePill}>
          <AppText variant="micro" color={CallSurfaceTokens.onDark} style={styles.noticePillText}>
            {notice}
          </AppText>
        </View>
      ) : null}

      {/* Compact Participant Strip when Screen-Sharing with 3+ Participants */}
      {hasMultiPeers && isAnyScreenShare ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.extraPeersScroll}
          contentContainerStyle={styles.extraPeersStrip}
        >
          {call.extraPeers.map((peer) => (
            <View key={peer.userId} style={styles.extraPeerChip}>
              <UserAvatar name={peer.name} avatarUrl={peer.avatarUrl} size={26} />
              <View>
                <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                  {peer.name}
                </AppText>
                <AppText variant="micro" color={peer.status === 'joined' ? '#86EFAC' : '#FDE68A'}>
                  {peer.status === 'joined' ? 'Joined' : 'Invited'}
                </AppText>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Movable / Draggable Floating PiP (Other User during Screen Share, Self during Video Call) */}
      {showFloatingPip ? (
        <DraggableCallPip
          stream={pipStream}
          mirror={pipMirror}
          label={pipLabel}
          fallbackName={pipFallbackName}
          fallbackAvatar={pipFallbackAvatar}
          onSwapPress={() => {
            if (!isAnyScreenShare) {
              void impactLight();
              setSwappedStage((prev) => !prev);
            }
          }}
        />
      ) : null}

      {/* Mid-Call Invite Colleague Drawer */}
      {inviteOpen ? (
        <View style={styles.inviteSheet}>
          <View style={styles.inviteHeader}>
            <AppText variant="cardTitle" color={CallSurfaceTokens.onDark}>
              Add Colleague to Call
            </AppText>
            <Pressable
              accessibilityLabel="Close invite drawer"
              onPress={() => setInviteOpen(false)}
            >
              <AppSymbol name="xmark.circle.fill" size={22} color="rgba(255,255,255,0.7)" />
            </Pressable>
          </View>
          <ScrollView style={styles.inviteList} contentContainerStyle={styles.inviteListContent}>
            {contactsQuery.isLoading ? (
              <AppText variant="caption" color="rgba(255,255,255,0.7)" style={styles.inviteLoading}>
                Loading colleagues...
              </AppText>
            ) : null}
            {(contactsQuery.data || [])
              .filter(
                (c) =>
                  c.hasAccount !== false &&
                  c.userId !== call.targetUserId &&
                  c.userId !== user?.id
              )
              .slice(0, 15)
              .map((c) => {
                const alreadyAdded = call.extraPeers.some((p) => p.userId === c.userId);
                return (
                  <Pressable
                    key={c.userId}
                    disabled={alreadyAdded}
                    accessibilityLabel={`Add ${c.name} to call`}
                    onPress={async () => {
                      setNotice(null);
                      try {
                        await webrtcEngine.inviteColleague(c.userId, {
                          name: c.name,
                          avatarUrl: c.avatarUrl,
                        });
                        void notifySuccess();
                        setNotice(`Invited ${c.name} to call`);
                        setInviteOpen(false);
                      } catch (e) {
                        setNotice(e instanceof Error ? e.message : `Unable to invite ${c.name}`);
                      }
                    }}
                    style={[styles.inviteRow, alreadyAdded && styles.disabledRow]}
                  >
                    <UserAvatar
                      name={c.name}
                      avatarUrl={c.avatarUrl}
                      size={36}
                      online={c.isOnline}
                    />
                    <View style={styles.flex}>
                      <AppText variant="body" color={CallSurfaceTokens.onDark}>
                        {c.name}
                      </AppText>
                      <AppText variant="micro" color="rgba(255,255,255,0.65)">
                        {alreadyAdded
                          ? 'Already invited'
                          : c.designation || c.department || c.email}
                      </AppText>
                    </View>
                    <AppSymbol
                      name={alreadyAdded ? 'checkmark.circle.fill' : 'plus.circle.fill'}
                      size={20}
                      color={alreadyAdded ? '#22C55E' : '#6C61FE'}
                    />
                  </Pressable>
                );
              })}
          </ScrollView>
        </View>
      ) : null}

      {/* Ephemeral In-Call Team Chat Drawer */}
      {inCallChatOpen ? (
        <InCallTeamChatDrawer onClose={() => setInCallChatOpen(false)} />
      ) : null}

      {/* Bottom Controls Dock */}
      <View style={styles.bottomDock}>
        <ControlBtn
          icon={call.isMuted ? 'mic.slash' : 'mic.fill'}
          label={call.isMuted ? 'Unmute' : 'Mute'}
          active={call.isMuted}
          onPress={() => webrtcEngine.toggleMute()}
        />
        <ControlBtn
          icon={call.isSpeakerOn ? 'speaker.wave.2' : 'speaker.slash'}
          label={call.isSpeakerOn ? 'Speaker' : 'Earpiece'}
          active={call.isSpeakerOn}
          onPress={() => webrtcEngine.toggleSpeaker()}
        />
        {call.callType === 'video' ? (
          <ControlBtn
            icon={call.isCameraOff ? 'video.slash' : 'video.fill'}
            label={call.isCameraOff ? 'Cam Off' : 'Camera'}
            active={call.isCameraOff}
            onPress={() => webrtcEngine.toggleCamera()}
          />
        ) : (
          <ControlBtn
            icon={call.isOnHold ? 'play.fill' : 'pause.fill'}
            label={call.isOnHold ? 'Resume' : 'Hold'}
            active={call.isOnHold}
            onPress={() => webrtcEngine.toggleHold()}
          />
        )}
        <ControlBtn
          icon="rectangle.on.rectangle"
          label={call.isScreenSharing ? 'Stop' : 'Share'}
          active={call.isScreenSharing}
          onPress={() => void handleToggleScreenShare()}
        />
        <ControlBtn
          icon="bubble.left.and.bubble.right"
          label="Chat"
          active={inCallChatOpen}
          badgeCount={inCallChatUnread}
          onPress={() => {
            setInviteOpen(false);
            setInCallChatOpen(!inCallChatOpen);
          }}
        />
        <ControlBtn
          icon="person.badge.plus"
          label="Invite"
          active={inviteOpen}
          onPress={() => {
            setInCallChatOpen(false);
            setInviteOpen((v) => !v);
          }}
        />
        <ControlBtn
          icon="phone.down.fill"
          label="End"
          danger
          onPress={() => void webrtcEngine.hangupDirectCall()}
        />
      </View>
    </View>
  );
}

// ── 2. ACTIVE MULTI-PARTICIPANT GROUP MEETING VIEW (UP TO 6 PEERS) ──────────

export function ActiveGroupMeetingView({ meeting }: { meeting: GroupMeetingState }) {
  const user = useAppStore((s) => s.user);
  const inCallChatOpen = useChatStore((s) => s.inCallChatOpen);
  const inCallChatUnread = useChatStore((s) => s.inCallChatUnread);
  const setInCallChatOpen = useChatStore((s) => s.setInCallChatOpen);
  const { width, height } = useWindowDimensions();
  const [, setTick] = useState(0);
  const firstVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const unsub = webrtcEngine.subscribeStreams(() => setTick((t) => t + 1));
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  const remoteStreams = webrtcEngine.getRemoteStreams();
  const tiles = [
    {
      userId: user?.id || 'me',
      name: `${user?.fullName || 'You'} (You)`,
      avatarUrl: user?.avatarUrl || null,
      isMuted: meeting.isMuted,
      isCameraOff: meeting.isCameraOff,
      isScreenSharing: Boolean(meeting.isScreenSharing),
      mirror: meeting.isFrontCamera,
      stream: meeting.isScreenSharing ? webrtcEngine.getScreenStream() : webrtcEngine.getLocalStream(),
    },
    ...meeting.participants.map((p) => ({
      ...p,
      mirror: false,
      stream: remoteStreams.get(p.userId) || null,
    })),
  ];

  const cols = width >= 760 ? Math.min(3, Math.max(2, tiles.length)) : tiles.length >= 2 ? 2 : 1;
  const rows = Math.ceil(tiles.length / cols);
  const tileW = Math.floor(Math.max(240, width - 24 - 10 * (cols - 1)) / cols);
  const tileH = Math.max(150, Math.min(300, Math.floor((height - 220 - 10 * (rows - 1)) / rows)));

  return (
    <View style={styles.fullStage}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Minimize meeting"
          onPress={() =>
            void triggerOutsideAppMinimize(firstVideoRef.current, {
              callId: meeting.callId,
              name: meeting.groupName,
              callType: meeting.callType,
            })
          }
          style={styles.topPill}
        >
          <AppSymbol name="pip.enter" size={16} color={CallSurfaceTokens.onDark} />
          <AppText variant="micro" color={CallSurfaceTokens.onDark}>
            Minimize
          </AppText>
        </Pressable>
        <View style={styles.topCenter}>
          <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
            {meeting.groupName}
          </AppText>
          <AppText variant="micro" color="rgba(255,255,255,0.7)" tabular>
            {`${tiles.length} in call · ${formatTimer(meeting.startedAt)}`}
          </AppText>
        </View>
        <View style={styles.spacer44} />
      </View>

      <View style={styles.gridStageWrap}>
        <ScrollView contentContainerStyle={styles.responsiveGrid} showsVerticalScrollIndicator={false}>
          {tiles.map((t, idx) => (
            <View
              key={t.userId}
              style={[styles.gridTileCard, { width: tileW, height: tileH }]}
            >
              <StreamVideoSurface
                stream={t.isCameraOff && !t.isScreenSharing ? null : t.stream}
                mirror={t.mirror}
                muted
                objectFit={t.isScreenSharing ? 'contain' : 'cover'}
                fallbackName={t.name}
                fallbackAvatar={t.avatarUrl}
                avatarSize={64}
                onVideoElement={idx === 0 ? (el) => { firstVideoRef.current = el; } : undefined}
              />
              <View style={styles.tileLabelBar}>
                <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1} style={styles.flex}>
                  {t.name}
                </AppText>
                {t.isMuted ? <AppSymbol name="mic.slash" size={12} color="#FCA5A5" /> : null}
                {t.isScreenSharing ? (
                  <AppSymbol name="rectangle.on.rectangle" size={12} color="#93C5FD" />
                ) : null}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {inCallChatOpen ? (
        <InCallTeamChatDrawer onClose={() => setInCallChatOpen(false)} />
      ) : null}

      <View style={styles.bottomDock}>
        <ControlBtn
          icon={meeting.isMuted ? 'mic.slash' : 'mic.fill'}
          label={meeting.isMuted ? 'Unmute' : 'Mute'}
          active={meeting.isMuted}
          onPress={() => webrtcEngine.toggleMute()}
        />
        <ControlBtn
          icon={meeting.isCameraOff ? 'video.slash' : 'video.fill'}
          label="Camera"
          active={meeting.isCameraOff}
          onPress={() => webrtcEngine.toggleCamera()}
        />
        <ControlBtn
          icon={meeting.isSpeakerOn ? 'speaker.wave.2' : 'speaker.slash'}
          label="Speaker"
          active={meeting.isSpeakerOn}
          onPress={() => webrtcEngine.toggleSpeaker()}
        />
        <ControlBtn
          icon="rectangle.on.rectangle"
          label={meeting.isScreenSharing ? 'Stop' : 'Share'}
          active={meeting.isScreenSharing}
          onPress={() => void webrtcEngine.toggleScreenShare()}
        />
        <ControlBtn
          icon="bubble.left.and.bubble.right"
          label="Chat"
          active={inCallChatOpen}
          badgeCount={inCallChatUnread}
          onPress={() => setInCallChatOpen(!inCallChatOpen)}
        />
        <ControlBtn
          icon="phone.down.fill"
          label={meeting.isHost ? 'End All' : 'Leave'}
          danger
          onPress={() => void webrtcEngine.leaveGroupMeeting(meeting.isHost)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  spacer44: { width: 44 },
  fullStage: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#11131A',
    justifyContent: 'space-between',
    paddingTop: 52,
    paddingBottom: 34,
    zIndex: 90,
  },
  avatarStage: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#191A22',
  },
  gridStageWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 12,
  },
  responsiveGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridTileCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#1F222B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    position: 'relative',
  },
  statusChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  voiceCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  pulseOuter: {
    padding: 12,
    borderRadius: 76,
    backgroundColor: 'rgba(108, 97, 254, 0.22)',
  },
  selfBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 5,
  },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  topCenter: { alignItems: 'center', flex: 1, paddingHorizontal: 10 },
  topRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qualityDot: { width: 10, height: 10, borderRadius: 5 },
  screenShareSplitRoot: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  presenterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  presenterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(13, 110, 253, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    flexShrink: 1,
  },
  stopSharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E11D48',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  screenShareCanvas: {
    width: '100%',
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: CallSurfaceTokens.stageBg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    position: 'relative',
  },
  liveShareTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.62)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  liveShareDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  belowShareScroll: { flex: 1 },
  belowShareGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    paddingBottom: 6,
  },
  belowShareTile: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#1F222B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    position: 'relative',
  },
  fallbackBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 122,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(120, 53, 15, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    zIndex: 14,
  },
  fallbackBannerText: {
    flex: 1,
    lineHeight: 16,
  },
  noticePill: {
    position: 'absolute',
    top: 106,
    left: 16,
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    zIndex: 16,
  },
  noticePillText: {
    textAlign: 'center',
    lineHeight: 16,
  },
  extraPeersScroll: {
    position: 'absolute',
    bottom: 118,
    left: 12,
    right: 12,
    flexGrow: 0,
    maxHeight: 54,
    zIndex: 6,
  },
  extraPeersStrip: {
    gap: 8,
    alignItems: 'center',
  },
  extraPeerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  disabledRow: { opacity: 0.55 },
  draggablePip: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    backgroundColor: '#1F222B',
    zIndex: 12,
  },
  pipLabelPill: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderRadius: Radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignItems: 'center',
  },
  bottomDock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    zIndex: 5,
  },
  ctrlItem: { alignItems: 'center', gap: 4, minWidth: 44 },
  ctrlCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ctrlBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomChatOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 108,
    zIndex: 28,
  },
  roomChatSheet: {
    backgroundColor: '#1A1D26',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 14,
    maxHeight: 360,
    gap: 10,
  },
  roomChatList: { maxHeight: 220, minHeight: 110 },
  roomChatListContent: { gap: 8, paddingVertical: 4 },
  roomChatEmpty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, gap: 8 },
  roomChatEmptyText: { textAlign: 'center', paddingHorizontal: 16 },
  roomMsgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  roomMsgRowMine: { justifyContent: 'flex-end' },
  roomMsgBubble: {
    maxWidth: '80%',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    gap: 2,
  },
  roomMsgBubbleMine: { backgroundColor: '#0D6EFD' },
  roomMsgBubbleOther: { backgroundColor: 'rgba(255,255,255,0.12)' },
  roomMsgTime: { alignSelf: 'flex-end', marginTop: 2 },
  roomComposerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.full,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
  },
  roomInput: {
    flex: 1,
    color: CallSurfaceTokens.onDark,
    fontSize: 14,
    paddingVertical: 6,
  },
  roomSendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0D6EFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteSheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 118,
    maxHeight: 280,
    backgroundColor: '#1F222B',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 14,
    gap: 10,
    zIndex: 25,
  },
  inviteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inviteList: { maxHeight: 220, minHeight: 120 },
  inviteListContent: { paddingBottom: 8 },
  inviteLoading: { paddingVertical: 16, textAlign: 'center' },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  tileLabelBar: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.58)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
});
