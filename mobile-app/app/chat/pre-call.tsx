import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StreamVideoSurface } from '@/components/calling/active-call-views';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  isWebRtcAvailable,
  webrtcEngine,
  type WebRtcMediaStreamLike,
} from '@/services/webrtc-engine';
import { CallSurfaceTokens, Radius } from '@/theme/tokens';
import type { CallType } from '@/types/chat';
import { impactLight, notifySuccess } from '@/utils/haptics';

const METER_BARS = 14;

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
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isSpeakerOn, setIsSpeakerOn] = useState(initialType === 'video');
  const [previewStream, setPreviewStream] = useState<WebRtcMediaStreamLike | null>(null);
  const [permissionChecking, setPermissionChecking] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [testingMic, setTestingMic] = useState(false);
  const [starting, setStarting] = useState(false);
  const handedOffRef = useRef(false);

  const isGroup = Boolean(params.groupId);
  const name = params.targetName || (isGroup ? 'Group Meeting' : 'Colleague');
  const avatar = params.targetAvatar || null;

  // Acquire live camera & microphone preview stream immediately (mirrors Webapp Pre-Call setup)
  useEffect(() => {
    let active = true;
    setPermissionChecking(true);
    void webrtcEngine
      .acquirePreviewMedia(callType, isFrontCamera)
      .then((stream) => {
        if (!active) return;
        setPreviewStream(stream);
        setPermissionChecking(false);
      })
      .catch(() => {
        if (active) setPermissionChecking(false);
      });

    return () => {
      active = false;
    };
  }, [callType]);

  // Sync live mic/camera track enabled state directly onto the preview stream
  useEffect(() => {
    previewStream?.getAudioTracks().forEach((t) => {
      t.enabled = micEnabled;
    });
  }, [previewStream, micEnabled]);

  useEffect(() => {
    previewStream?.getVideoTracks().forEach((t) => {
      t.enabled = camEnabled && callType === 'video';
    });
  }, [previewStream, camEnabled, callType]);

  // Release preview stream if user cancels without starting the call
  useEffect(() => {
    return () => {
      if (!handedOffRef.current) {
        webrtcEngine.releasePreviewMedia();
      }
    };
  }, []);

  // Real microphone level meter via Web Audio AnalyserNode when available;
  // on native platforms reflects deterministic live audio track readiness without synthetic randomness.
  useEffect(() => {
    if (!micEnabled || !previewStream) {
      setMicLevel(0);
      return;
    }
    const audioTrack = previewStream.getAudioTracks()[0];
    if (!audioTrack || audioTrack.readyState === 'ended') {
      setMicLevel(0);
      return;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;

    if (AudioCtx && typeof MediaStream !== 'undefined' && previewStream instanceof MediaStream) {
      let rafId: number | null = null;
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(previewStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          setMicLevel(Math.min(100, Math.round(rms * 240)));
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
        return () => {
          if (rafId !== null) cancelAnimationFrame(rafId);
          void ctx?.close().catch(() => {});
        };
      } catch {
        void ctx?.close().catch(() => {});
      }
    }

    const syncTrackState = () => {
      const active = audioTrack.readyState === 'live' && audioTrack.enabled;
      setMicLevel(active ? (testingMic ? 75 : 45) : 0);
    };
    syncTrackState();
    const timer = setInterval(syncTrackState, 500);
    return () => clearInterval(timer);
  }, [micEnabled, previewStream, testingMic]);

  const handleFlipCamera = () => {
    void impactLight();
    webrtcEngine.flipPreviewCamera();
    setIsFrontCamera((prev) => !prev);
  };

  const handleTestMicPulse = () => {
    void notifySuccess();
    setMicEnabled(true);
    setTestingMic(true);
    setTimeout(() => setTestingMic(false), 2400);
  };

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    handedOffRef.current = true;
    void impactLight();
    router.back();
    if (isGroup && params.groupId) {
      await webrtcEngine.startGroupMeeting({
        groupId: params.groupId,
        groupName: name,
        groupAvatarUrl: avatar,
        callType,
      });
      if (!micEnabled) webrtcEngine.toggleMute();
      if (callType === 'video' && !camEnabled) webrtcEngine.toggleCamera();
    } else if (params.targetUserId) {
      await webrtcEngine.startDirectCall({
        targetUserId: params.targetUserId,
        targetName: name,
        targetAvatar: avatar,
        callType,
        threadId: params.threadId || null,
        initialMuted: !micEnabled,
        initialCameraOff: callType === 'audio' || !camEnabled,
        initialFrontCamera: isFrontCamera,
        initialSpeakerOn: isSpeakerOn,
      });
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: isGroup
            ? 'Group Meeting Setup'
            : callType === 'video'
              ? 'Video Call Setup'
              : 'Voice Call Setup',
        }}
      />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            onPress: () => {
              webrtcEngine.releasePreviewMedia();
              router.back();
            },
          },
        ]}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Compact Target Header Strip */}
        <View style={styles.headerRow}>
          <UserAvatar name={name} avatarUrl={avatar} isGroup={isGroup} size={42} />
          <View style={styles.flex}>
            <AppText variant="cardTitle" numberOfLines={1}>
              {name}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              Check your camera &amp; microphone before starting
            </AppText>
          </View>
          <View style={[styles.modeSwitch, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voice call mode"
              onPress={() => {
                void impactLight();
                setCallType('audio');
                setCamEnabled(false);
                setIsSpeakerOn(false);
              }}
              style={[
                styles.modeSeg,
                callType === 'audio' && { backgroundColor: theme.brandPrimary },
              ]}
            >
              <AppSymbol
                name="phone.fill"
                size={13}
                color={callType === 'audio' ? theme.textOnBrand : theme.textSecondary}
              />
              <AppText
                variant="micro"
                color={callType === 'audio' ? theme.textOnBrand : theme.textSecondary}
              >
                Voice
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Video call mode"
              onPress={() => {
                void impactLight();
                setCallType('video');
                setCamEnabled(true);
                setIsSpeakerOn(true);
              }}
              style={[
                styles.modeSeg,
                callType === 'video' && { backgroundColor: theme.brandPrimary },
              ]}
            >
              <AppSymbol
                name="video.fill"
                size={13}
                color={callType === 'video' ? theme.textOnBrand : theme.textSecondary}
              />
              <AppText
                variant="micro"
                color={callType === 'video' ? theme.textOnBrand : theme.textSecondary}
              >
                Video
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Live Camera Preview Stage OR Compact Voice Card (Zero Wasted Whitespace) */}
        {callType === 'video' ? (
          <View style={[styles.previewCard, { borderColor: theme.border }]}>
            <StreamVideoSurface
              stream={camEnabled ? previewStream : null}
              mirror={isFrontCamera}
              muted
              objectFit="cover"
              zOrder={0}
              fallbackName={name}
              fallbackAvatar={avatar}
              avatarSize={76}
            />

            {/* Top-Right HD Ready + Flip Camera */}
            <View style={styles.previewTopRight}>
              <View style={styles.previewBadge}>
                <AppSymbol name="shield.checkmark" size={12} color="#22C55E" filled />
                <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                  {permissionChecking ? 'Checking...' : camEnabled ? 'HD Preview' : 'Cam Off'}
                </AppText>
              </View>
              {camEnabled && previewStream ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Switch front or back camera"
                  onPress={handleFlipCamera}
                  style={styles.flipOverlayBtn}
                >
                  <AppSymbol name="camera.rotate" size={16} color={CallSurfaceTokens.onDark} />
                </Pressable>
              ) : null}
            </View>

            {/* Bottom-Left Mic Live Pill */}
            <View style={styles.previewBottomLeft}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: micEnabled ? '#22C55E' : '#F59E0B' },
                ]}
              />
              <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                {micEnabled ? 'Mic Live' : 'Mic Muted'}
              </AppText>
            </View>

            {/* Bottom-Right Quick Camera/Mic Toggles overlaid cleanly */}
            <View style={styles.previewBottomRight}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                onPress={() => {
                  void impactLight();
                  setMicEnabled((v) => !v);
                }}
                style={[
                  styles.overlayIconBtn,
                  !micEnabled && { backgroundColor: '#E11D48' },
                ]}
              >
                <AppSymbol name={micEnabled ? 'mic.fill' : 'mic.slash'} size={16} color={CallSurfaceTokens.onDark} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={camEnabled ? 'Turn camera off' : 'Turn camera on'}
                onPress={() => {
                  void impactLight();
                  setCamEnabled((v) => !v);
                }}
                style={[
                  styles.overlayIconBtn,
                  !camEnabled && { backgroundColor: '#E11D48' },
                ]}
              >
                <AppSymbol name={camEnabled ? 'video.fill' : 'video.slash'} size={16} color={CallSurfaceTokens.onDark} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.voiceCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={[styles.avatarHalo, { backgroundColor: theme.bgBrandSoft }]}>
              <UserAvatar name={name} avatarUrl={avatar} isGroup={isGroup} size={74} />
            </View>
            <AppText variant="cardTitle">{name}</AppText>
            <View style={[styles.voiceStatusPill, { backgroundColor: theme.bgBrandSoft }]}>
              <AppSymbol
                name={micEnabled ? 'mic.fill' : 'mic.slash'}
                size={12}
                color={micEnabled ? theme.brandPrimary : theme.danger}
              />
              <AppText variant="micro" color={micEnabled ? theme.brandPrimary : theme.danger}>
                {micEnabled ? 'Microphone Ready' : 'Microphone Muted'}
              </AppText>
            </View>
          </View>
        )}

        {/* Live Microphone Input Test Meter (Matching Webapp) */}
        <View style={[styles.meterCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.meterHeader}>
            <View style={styles.meterTitleRow}>
              <AppSymbol
                name="waveform"
                size={15}
                color={micEnabled && micLevel > 10 ? theme.success : theme.textMuted}
              />
              <AppText variant="captionSemiBold">Microphone Test</AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Test microphone"
              onPress={handleTestMicPulse}
              style={[styles.testChip, { backgroundColor: theme.bgBrandSoft }]}
            >
              <AppSymbol name="speaker.wave.2" size={12} color={theme.brandPrimary} />
              <AppText variant="micro" color={theme.brandPrimary}>
                {testingMic ? 'Testing...' : 'Test Mic'}
              </AppText>
            </Pressable>
          </View>
          <View style={[styles.meterTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
            {Array.from({ length: METER_BARS }).map((_, idx) => {
              const threshold = ((idx + 1) / METER_BARS) * 100;
              const lit = micEnabled && micLevel >= threshold;
              const barColor = !lit
                ? theme.border
                : idx >= 11
                  ? theme.danger
                  : idx >= 8
                    ? theme.warning
                    : theme.success;
              return <View key={idx} style={[styles.meterBar, { backgroundColor: barColor }]} />;
            })}
          </View>
        </View>

        {/* Device Switch Controls Row (Mic, Camera, Flip Camera, Speaker/Earpiece) */}
        <View style={styles.deviceGrid}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void impactLight();
              setMicEnabled((v) => !v);
            }}
            style={[
              styles.deviceChip,
              {
                backgroundColor: micEnabled ? theme.bgSurface : theme.bgDangerSoft,
                borderColor: micEnabled ? theme.border : theme.danger,
              },
            ]}
          >
            <AppSymbol
              name={micEnabled ? 'mic.fill' : 'mic.slash'}
              size={18}
              color={micEnabled ? theme.brandPrimary : theme.danger}
            />
            <AppText variant="micro" color={micEnabled ? theme.textPrimary : theme.danger}>
              {micEnabled ? 'Mic On' : 'Muted'}
            </AppText>
          </Pressable>

          {callType === 'video' ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void impactLight();
                  setCamEnabled((v) => !v);
                }}
                style={[
                  styles.deviceChip,
                  {
                    backgroundColor: camEnabled ? theme.bgSurface : theme.bgDangerSoft,
                    borderColor: camEnabled ? theme.border : theme.danger,
                  },
                ]}
              >
                <AppSymbol
                  name={camEnabled ? 'video.fill' : 'video.slash'}
                  size={18}
                  color={camEnabled ? theme.brandPrimary : theme.danger}
                />
                <AppText variant="micro" color={camEnabled ? theme.textPrimary : theme.danger}>
                  {camEnabled ? 'Cam On' : 'Cam Off'}
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={handleFlipCamera}
                style={[
                  styles.deviceChip,
                  { backgroundColor: theme.bgSurface, borderColor: theme.border },
                ]}
              >
                <AppSymbol
                  name="camera.rotate"
                  size={18}
                  color={theme.brandPrimary}
                />
                <AppText variant="micro" color={theme.textPrimary}>
                  {isFrontCamera ? 'Front' : 'Back'}
                </AppText>
              </Pressable>
            </>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void impactLight();
              setIsSpeakerOn((v) => !v);
            }}
            style={[
              styles.deviceChip,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <AppSymbol
              name={isSpeakerOn ? 'speaker.wave.2' : 'speaker.slash'}
              size={18}
              color={theme.brandPrimary}
            />
            <AppText variant="micro" color={theme.textPrimary}>
              {isSpeakerOn ? 'Speaker' : 'Earpiece'}
            </AppText>
          </Pressable>
        </View>

        {!isWebRtcAvailable() ? (
          <View style={[styles.notice, { backgroundColor: theme.bgWarningSoft }]}>
            <AppText variant="micro" color={theme.warning}>
              Expo Go mode: install the Master HRMS native APK for full camera, mic &amp; screen share.
            </AppText>
          </View>
        ) : null}

        {/* Action Footer: Cancel + Start Video/Voice Call */}
        <View style={styles.footerRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              webrtcEngine.releasePreviewMedia();
              router.back();
            }}
            style={[styles.cancelBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              Cancel
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleStart()}
            disabled={starting}
            style={[styles.startBtn, { backgroundColor: '#16A34A' }]}
          >
            <AppSymbol
              name={callType === 'video' ? 'video.fill' : 'phone.fill'}
              size={17}
              color={CallSurfaceTokens.onDark}
            />
            <AppText variant="bodySemiBold" color={CallSurfaceTokens.onDark}>
              {starting
                ? 'Starting...'
                : isGroup
                  ? 'Start Meeting'
                  : callType === 'video'
                    ? 'Start Video Call'
                    : 'Start Voice Call'}
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: Radius.full,
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modeSeg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  previewCard: {
    width: '100%',
    height: 240,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#141720',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  previewTopRight: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.7)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  flipOverlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBottomLeft: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.72)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  previewBottomRight: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    gap: 8,
  },
  overlayIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceCard: {
    width: '100%',
    paddingVertical: 22,
    paddingHorizontal: 16,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
  },
  avatarHalo: {
    padding: 8,
    borderRadius: 48,
  },
  voiceStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  meterCard: {
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  meterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  meterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  meterTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 14,
    borderRadius: Radius.sm,
    paddingHorizontal: 6,
  },
  meterBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  deviceGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  deviceChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  notice: {
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radius.full,
  },
});
