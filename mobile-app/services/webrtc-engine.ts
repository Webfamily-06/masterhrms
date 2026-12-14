import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { chatApi } from '@/services/chat-api';
import { chatRealtime } from '@/services/chat-realtime';
import { isExpoGo, requestPermission } from '@/services/permissions';
import {
  dismissIncomingCallLocalNotification,
  dismissOngoingCallNotification,
  startNativeCallForegroundService,
  stopNativeCallForegroundService,
} from '@/services/push-notifications';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import type { CallType, IceServerConfig, IncomingCallPayload } from '@/types/chat';
import { extractAvatarUrl } from '@/utils/media-url';

export interface WebRtcMediaTrackLike {
  id?: string;
  kind: string;
  enabled: boolean;
  readyState?: string;
  stop: () => void;
  _switchCamera?: () => void;
  onended?: (() => void) | null;
  onunmute?: (() => void) | null;
}

export interface WebRtcMediaStreamLike {
  id?: string;
  toURL?: () => string;
  getTracks: () => WebRtcMediaTrackLike[];
  getAudioTracks: () => WebRtcMediaTrackLike[];
  getVideoTracks: () => WebRtcMediaTrackLike[];
  addTrack?: (track: WebRtcMediaTrackLike) => void;
  removeTrack?: (track: WebRtcMediaTrackLike) => void;
}

interface NativeWebRtcBindings {
  RTCPeerConnection: new (cfg: { iceServers: IceServerConfig[]; iceCandidatePoolSize?: number }) => RTCPeerConnectionLike;
  RTCSessionDescription: new (init: Record<string, unknown>) => unknown;
  RTCIceCandidate: new (init: Record<string, unknown>) => unknown;
  MediaStream?: new (tracks?: unknown[]) => WebRtcMediaStreamLike;
  mediaDevices: {
    getUserMedia: (constraints: Record<string, unknown>) => Promise<WebRtcMediaStreamLike>;
    getDisplayMedia?: (constraints?: Record<string, unknown>) => Promise<WebRtcMediaStreamLike>;
  };
  RTCView?: React.ComponentType<{
    streamURL: string;
    style?: unknown;
    objectFit?: string;
    mirror?: boolean;
    zOrder?: number;
  }>;
}

interface RTCPeerConnectionLike {
  addTrack?: (track: unknown, stream: unknown) => void;
  addStream?: (stream: unknown) => void;
  getSenders?: () => {
    track?: { id?: string; kind?: string } | null;
    replaceTrack?: (track: unknown) => Promise<void>;
  }[];
  createOffer: (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  createAnswer: (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  setLocalDescription: (desc: unknown) => Promise<void>;
  setRemoteDescription: (desc: unknown) => Promise<void>;
  addIceCandidate: (cand: unknown) => Promise<void>;
  getStats?: () => Promise<Map<string, Record<string, unknown>> | Record<string, Record<string, unknown>>>;
  close: () => void;
  onicecandidate: ((ev: { candidate?: Record<string, unknown> | null }) => void) | null;
  ontrack?: ((ev: { track?: WebRtcMediaTrackLike; streams?: WebRtcMediaStreamLike[] }) => void) | null;
  onremovetrack?: ((ev: { track?: WebRtcMediaTrackLike }) => void) | null;
  onaddstream?: ((ev: { stream?: WebRtcMediaStreamLike }) => void) | null;
  onconnectionstatechange?: (() => void) | null;
  oniceconnectionstatechange?: (() => void) | null;
  connectionState?: string;
  iceConnectionState?: string;
  signalingState?: string;
  remoteDescription?: unknown;
}

interface InCallManagerLike {
  start: (opts: { media: 'audio' | 'video'; ringback?: string }) => void;
  stop: () => void;
  setForceSpeakerphoneOn: (flag: boolean) => void;
  setMicrophoneMute: (flag: boolean) => void;
}

let cachedWebRtc: NativeWebRtcBindings | null | undefined;
let cachedInCall: InCallManagerLike | null | undefined;

export function getWebRtcBindings(): NativeWebRtcBindings | null {
  if (cachedWebRtc) return cachedWebRtc;
  if (Platform.OS === 'web') {
    const g = globalThis as unknown as {
      RTCPeerConnection?: NativeWebRtcBindings['RTCPeerConnection'];
      RTCSessionDescription?: NativeWebRtcBindings['RTCSessionDescription'];
      RTCIceCandidate?: NativeWebRtcBindings['RTCIceCandidate'];
      MediaStream?: NativeWebRtcBindings['MediaStream'];
      navigator?: { mediaDevices?: NativeWebRtcBindings['mediaDevices'] };
    };
    if (g.RTCPeerConnection && g.navigator?.mediaDevices) {
      cachedWebRtc = {
        RTCPeerConnection: g.RTCPeerConnection,
        RTCSessionDescription: g.RTCSessionDescription || (Object as unknown as NativeWebRtcBindings['RTCSessionDescription']),
        RTCIceCandidate: g.RTCIceCandidate || (Object as unknown as NativeWebRtcBindings['RTCIceCandidate']),
        MediaStream: g.MediaStream,
        mediaDevices: g.navigator.mediaDevices,
      };
      return cachedWebRtc;
    }
    return null;
  }

  // Expo Go does not include the native react-native-webrtc C++ binary
  if (isExpoGo()) {
    cachedWebRtc = null;
    return null;
  }

  try {
    // Lazy-loaded so Expo Go / Web never crash when native C++ WebRTC binary is absent.
    // On RN 0.88 Bridgeless/New Arch, NativeModules.WebRTCModule may initialize lazily on require().
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rnWebRtc = require('react-native-webrtc') as NativeWebRtcBindings;
    const hasNativeWebRtc = Boolean(
      NativeModules?.WebRTCModule || TurboModuleRegistry?.get?.('WebRTCModule')
    );
    if (hasNativeWebRtc && rnWebRtc && typeof rnWebRtc.RTCPeerConnection === 'function') {
      cachedWebRtc = rnWebRtc;
      return cachedWebRtc;
    }
  } catch {
    // Running without native react-native-webrtc binary
  }
  return null;
}

function getInCallManager(): InCallManagerLike | null {
  if (cachedInCall !== undefined) return cachedInCall;
  if (Platform.OS === 'web') {
    cachedInCall = null;
    return null;
  }
  const hasNativeInCall = Boolean(
    NativeModules?.InCallManager || TurboModuleRegistry?.get?.('InCallManager')
  );
  if (!hasNativeInCall) {
    cachedInCall = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-incall-manager');
    cachedInCall = (mod?.default || mod) as InCallManagerLike;
    return cachedInCall;
  } catch {
    cachedInCall = null;
    return null;
  }
}

export function isWebRtcAvailable(): boolean {
  return Boolean(getWebRtcBindings());
}

type StreamListener = () => void;

class WebRtcCallingEngine {
  private localStream: WebRtcMediaStreamLike | null = null;
  private previewStream: WebRtcMediaStreamLike | null = null;
  private screenStream: WebRtcMediaStreamLike | null = null;
  private remoteStreams = new Map<string, WebRtcMediaStreamLike>();
  private remoteTracks = new Map<string, WebRtcMediaTrackLike[]>();
  private peers = new Map<string, RTCPeerConnectionLike>();
  private pendingCandidates = new Map<string, Record<string, unknown>[]>();
  private offeredPeers = new Set<string>();
  private answeredPeers = new Set<string>();
  private lastRemoteSdp = new Map<string, string>();
  private streamRevision = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private ringingPollTimer: ReturnType<typeof setInterval> | null = null;
  private signalPollTimer: ReturnType<typeof setInterval> | null = null;
  private signalPollInFlight = false;
  private lastSignalCursor: string | undefined = undefined;
  private seenSignalIds = new Set<string>();
  private offerRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private calleeReadyRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private streamListeners = new Set<StreamListener>();
  private signalingBound = false;

  private sendSignalToPeer(
    callId: string,
    peerUserId: string,
    signal: Record<string, unknown>,
    isGroup: boolean
  ) {
    const enrichedSignal =
      typeof signal._sid === 'string' && signal._sid
        ? signal
        : {
            ...signal,
            _sid: `mob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          };
    // Use Socket.IO only when a live WebSocket is actually open; otherwise relay via REST + Pusher (Vercel serverless)
    if (chatRealtime.isSocketConnected()) {
      if (isGroup) {
        chatRealtime.emitCallEvent('group-call:signal', { callId, targetUserId: peerUserId, signal: enrichedSignal });
      } else {
        chatRealtime.emitCallEvent('call:signal', { callId, targetUserId: peerUserId, signal: enrichedSignal });
      }
      return;
    }
    if (isGroup) {
      void chatApi.signalGroupMeeting(callId, peerUserId, enrichedSignal).catch(() => {});
    } else {
      void chatApi.sendCallSignal(callId, peerUserId, enrichedSignal).catch(() => {});
    }
  }

  private serializeSessionDesc(desc: Record<string, unknown>): Record<string, unknown> {
    if (typeof desc.toJSON === 'function') {
      return (desc.toJSON as () => Record<string, unknown>)();
    }
    return { type: desc.type, sdp: desc.sdp };
  }

  private serializeIceCandidate(cand: Record<string, unknown>): Record<string, unknown> {
    if (typeof cand.toJSON === 'function') {
      return (cand.toJSON as () => Record<string, unknown>)();
    }
    return {
      candidate: cand.candidate,
      sdpMid: cand.sdpMid,
      sdpMLineIndex: cand.sdpMLineIndex,
    };
  }

  private attachLocalTracksToPeer(pc: RTCPeerConnectionLike) {
    const activeStream = this.localStream;
    const screenVideo = this.screenStream?.getVideoTracks()?.[0] ?? null;
    if (!activeStream && !screenVideo) return;

    if (typeof pc.addTrack === 'function') {
      const existingSenders = pc.getSenders?.() || [];
      const existingIds = new Set(existingSenders.map((s) => s.track?.id).filter(Boolean));
      const hasVideoSender = existingSenders.some((s) => s.track?.kind === 'video');
      const hasAudioSender = existingSenders.some((s) => s.track?.kind === 'audio');

      if (activeStream) {
        for (const track of activeStream.getTracks()) {
          if (track.kind === 'video' && screenVideo) continue;
          if (track.id && existingIds.has(track.id)) continue;
          if (track.kind === 'audio' && hasAudioSender) continue;
          if (track.kind === 'video' && hasVideoSender) continue;
          try {
            pc.addTrack(track, activeStream);
          } catch {
            // ignore duplicate track
          }
        }
      }
      if (screenVideo && !hasVideoSender && this.screenStream) {
        try {
          pc.addTrack(screenVideo, this.screenStream);
        } catch {
          // ignore duplicate track
        }
      }
    } else if (activeStream && typeof pc.addStream === 'function') {
      pc.addStream(activeStream);
    }
  }

  public subscribeStreams(cb: StreamListener): () => void {
    this.streamListeners.add(cb);
    return () => {
      this.streamListeners.delete(cb);
    };
  }

  private notifyStreams() {
    this.streamRevision += 1;
    this.streamListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore
      }
    });
  }

  public getStreamRevision(): number {
    return this.streamRevision;
  }

  public getPreviewStream(): WebRtcMediaStreamLike | null {
    return this.previewStream;
  }

  public async acquirePreviewMedia(callType: CallType, isFrontCamera = true): Promise<WebRtcMediaStreamLike | null> {
    await requestPermission('microphone');
    if (callType === 'video') {
      await requestPermission('camera');
    }
    const bindings = getWebRtcBindings();
    if (!bindings) return null;

    if (this.previewStream) {
      const hasLiveVideo = this.previewStream.getVideoTracks().some((t) => t.readyState !== 'ended');
      const hasLiveAudio = this.previewStream.getAudioTracks().some((t) => t.readyState !== 'ended');
      if (hasLiveAudio && (callType === 'audio' || hasLiveVideo)) {
        return this.previewStream;
      }
      this.releasePreviewMedia();
    }

    try {
      const stream = await bindings.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video' ? { facingMode: isFrontCamera ? 'user' : 'environment' } : false,
      });
      this.previewStream = stream;
      this.notifyStreams();
      return stream;
    } catch {
      if (callType === 'video') {
        try {
          const audioOnly = await bindings.mediaDevices.getUserMedia({ audio: true, video: false });
          this.previewStream = audioOnly;
          this.notifyStreams();
          return audioOnly;
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  public flipPreviewCamera(): void {
    this.previewStream?.getVideoTracks().forEach((t) => {
      t._switchCamera?.();
    });
  }

  public releasePreviewMedia(): void {
    if (!this.previewStream) return;
    if (this.previewStream !== this.localStream) {
      this.previewStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    this.previewStream = null;
    this.notifyStreams();
  }

  public getLocalStream() {
    return this.localStream;
  }

  public getScreenStream() {
    return this.screenStream;
  }

  public getRemoteStreams() {
    return this.remoteStreams;
  }

  public bindSignalingListeners() {
    if (this.signalingBound) return;
    this.signalingBound = true;

    const handleDirectAccepted = async (data: Record<string, unknown>) => {
      const call = useChatStore.getState().activeCall;
      if (!call || (data.callId && data.callId !== call.callId)) return;
      if (this.ringingPollTimer) {
        clearInterval(this.ringingPollTimer);
        this.ringingPollTimer = null;
      }
      useChatStore.getState().patchActiveCall({
        status: 'connecting',
        startedAt: call.startedAt || Date.now(),
      });
      // Only the outgoing caller sends the initial SDP offer (prevents bilateral offer glare)
      if (call.direction === 'outgoing') {
        const key = `${call.callId}:${call.targetUserId}`;
        if (!this.offeredPeers.has(key)) {
          this.offeredPeers.add(key);
          await this.createOfferForPeer(call.callId, call.targetUserId, false);
          // Retry once after 3.2s if callee hadn't finished wiring its RTCPeerConnection yet
          if (this.offerRetryTimer) clearTimeout(this.offerRetryTimer);
          this.offerRetryTimer = setTimeout(() => {
            const latest = useChatStore.getState().activeCall;
            if (latest && latest.callId === call.callId && !this.answeredPeers.has(call.targetUserId)) {
              void this.createOfferForPeer(call.callId, call.targetUserId, false);
            }
          }, 3200);
        }
      }
    };

    chatRealtime.on('call:accepted', (d) => void handleDirectAccepted(d));
    chatRealtime.on('call.accepted', (d) => void handleDirectAccepted(d));

    chatRealtime.on('call:chat', (data) => {
      const store = useChatStore.getState();
      const activeId = store.activeCall?.callId || store.activeGroupMeeting?.callId || '';
      const msgCallId = String(data.callId || '');
      if (!activeId || !msgCallId || msgCallId !== activeId) return;
      const content = typeof data.content === 'string' ? data.content.trim() : '';
      if (!content) return;
      const myId = useAppStore.getState().user?.id || '';
      const senderId = String(data.senderId || '');
      store.appendInCallMessage({
        id: String(data.id || `callmsg_${Date.now()}`),
        callId: msgCallId,
        senderId,
        senderName: String(data.senderName || 'Colleague'),
        senderAvatar: extractAvatarUrl(data),
        content,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
        mine: Boolean(myId && senderId === myId),
      });
    });

    chatRealtime.on('call:signal', (data) => {
      const callId = String(data.callId || '');
      const fromUserId = String(data.fromUserId || data.senderId || '');
      const signal = data.signal as Record<string, unknown> | undefined;
      if (callId && fromUserId && signal) {
        void this.handleIncomingSignal(callId, fromUserId, signal, false);
      }
    });

    chatRealtime.on('call:media-state', (data) => {
      const call = useChatStore.getState().activeCall;
      if (!call || (data.callId && data.callId !== call.callId)) return;
      const mediaType = String(data.type || '').toLowerCase();
      if (mediaType === 'hold' || mediaType === 'call-hold') {
        useChatStore.getState().patchActiveCall({ remoteOnHold: Boolean(data.active) });
      } else if (
        mediaType === 'screen-share' ||
        mediaType === 'screen_share' ||
        mediaType === 'screenshare'
      ) {
        useChatStore.getState().patchActiveCall({
          remoteScreenSharing: Boolean(data.active),
          remoteScreenShareName: Boolean(data.active)
            ? String(data.fromUserName || call.targetName || 'Colleague')
            : null,
        });
        this.notifyStreams();
      }
    });

    chatRealtime.on('call:participant_invited', (data) => {
      const call = useChatStore.getState().activeCall;
      if (!call || (data.callId && data.callId !== call.callId)) return;
      const invited = (data.invitedUser || data.participant || data) as Record<string, unknown>;
      const uid = String(invited.userId || invited.id || '');
      const myId = useAppStore.getState().user?.id;
      if (!uid || uid === myId || uid === call.targetUserId) return;
      const existing = call.extraPeers.filter((p) => p.userId !== uid);
      useChatStore.getState().patchActiveCall({
        extraPeers: [
          ...existing,
          {
            userId: uid,
            name: String(invited.fullName || invited.name || invited.email || 'Colleague'),
            avatarUrl: extractAvatarUrl(invited),
            isMuted: false,
            isCameraOff: call.callType === 'audio',
            isScreenSharing: false,
            isSpeaking: false,
            status: 'invited',
          },
        ],
      });
    });

    chatRealtime.on('call:participant_joined', (data) => {
      const call = useChatStore.getState().activeCall;
      if (!call || (data.callId && data.callId !== call.callId)) return;
      const uid = String(data.userId || (data.user as Record<string, unknown> | undefined)?.id || '');
      const myId = useAppStore.getState().user?.id || '';
      if (!uid || uid === myId) return;
      const userObj = (data.user || data.participant || data) as Record<string, unknown>;
      if (uid !== call.targetUserId) {
        const existing = call.extraPeers.filter((p) => p.userId !== uid);
        useChatStore.getState().patchActiveCall({
          extraPeers: [
            ...existing,
            {
              userId: uid,
              name: String(userObj.fullName || userObj.name || 'Colleague'),
              avatarUrl: extractAvatarUrl(userObj),
              isMuted: false,
              isCameraOff: call.callType === 'audio',
              isScreenSharing: false,
              isSpeaking: false,
              status: 'joined',
            },
          ],
        });
        if (!this.peers.has(uid) && myId < uid) {
          void this.createOfferForPeer(call.callId, uid, false);
        }
      }
    });

    chatRealtime.on('call:participant_left', (data) => {
      const call = useChatStore.getState().activeCall;
      const uid = String(data.userId || '');
      if (!call || !uid) return;
      this.closePeer(uid);
      useChatStore.getState().patchActiveCall({
        extraPeers: call.extraPeers.filter((p) => p.userId !== uid),
      });
    });

    const handleEnded = (data: Record<string, unknown>) => {
      const call = useChatStore.getState().activeCall;
      if (!call || (data.callId && data.callId !== call.callId)) return;
      const elapsed = call.startedAt ? Math.max(0, Math.round((Date.now() - call.startedAt) / 1000)) : 0;
      const summary = {
        name: call.targetName,
        avatarUrl: call.targetAvatar,
        callType: call.callType,
        durationSeconds: elapsed,
        status: String(data.reason || 'ended'),
        targetUserId: call.targetUserId,
        threadId: call.threadId,
      };
      this.cleanup();
      useChatStore.getState().setActiveCall(null);
      useChatStore.getState().setPostCallSummary(summary);
    };

    ['call:ended', 'call.ended', 'call:rejected', 'call.rejected'].forEach((evt) => {
      chatRealtime.on(evt, handleEnded);
    });

    ['call:participant:reconnecting', 'call.participant.reconnecting'].forEach((evt) => {
      chatRealtime.on(evt, () => {
        if (!useChatStore.getState().activeCall) return;
        let secs = 30;
        useChatStore.getState().patchActiveCall({ status: 'reconnecting', reconnectingCountdown: secs });
        if (this.reconnectTimer) clearInterval(this.reconnectTimer);
        this.reconnectTimer = setInterval(() => {
          secs -= 1;
          if (secs <= 0) {
            if (this.reconnectTimer) clearInterval(this.reconnectTimer);
            return;
          }
          useChatStore.getState().patchActiveCall({ reconnectingCountdown: secs });
        }, 1000);
      });
    });

    ['call:participant:joined', 'call.participant.joined', 'call.reconnected'].forEach((evt) => {
      chatRealtime.on(evt, () => {
        if (this.reconnectTimer) clearInterval(this.reconnectTimer);
        if (useChatStore.getState().activeCall) {
          useChatStore.getState().patchActiveCall({ status: 'connected', reconnectingCountdown: null });
        }
      });
    });

    // Group Meeting Signaling (up to 6-peer mesh)
    chatRealtime.on('group-call:user_joined', (data) => {
      const meeting = useChatStore.getState().activeGroupMeeting;
      if (!meeting || (data.callId && data.callId !== meeting.callId)) return;
      const uid = String(data.userId || '');
      const myId = useAppStore.getState().user?.id;
      if (!uid || uid === myId) return;
      useChatStore.getState().upsertGroupMeetingParticipant({
        userId: uid,
        name: String(data.name || 'Colleague'),
        avatarUrl: extractAvatarUrl(data),
        isMuted: false,
        isCameraOff: meeting.callType === 'audio',
        isScreenSharing: false,
        isSpeaking: false,
      });
      void this.createOfferForPeer(meeting.callId, uid, true);
    });

    chatRealtime.on('group-call:signal', (data) => {
      const callId = String(data.callId || '');
      const fromUserId = String(data.fromUserId || data.senderId || '');
      const signal = data.signal as Record<string, unknown> | undefined;
      if (callId && fromUserId && signal) {
        void this.handleIncomingSignal(callId, fromUserId, signal, true);
      }
    });

    chatRealtime.on('group-call:media_state', (data) => {
      const meeting = useChatStore.getState().activeGroupMeeting;
      const uid = String(data.userId || '');
      if (!meeting || !uid) return;
      const existing = meeting.participants.find((p) => p.userId === uid);
      if (!existing) return;
      useChatStore.getState().upsertGroupMeetingParticipant({
        ...existing,
        isMuted: data.isMuted !== undefined ? Boolean(data.isMuted) : existing.isMuted,
        isCameraOff: data.isCameraOff !== undefined ? Boolean(data.isCameraOff) : existing.isCameraOff,
        isScreenSharing:
          data.isScreenSharing !== undefined ? Boolean(data.isScreenSharing) : existing.isScreenSharing,
        isSpeaking: data.isSpeaking !== undefined ? Boolean(data.isSpeaking) : existing.isSpeaking,
      });
    });

    chatRealtime.on('group-call:user_left', (data) => {
      const uid = String(data.userId || '');
      if (!uid) return;
      this.closePeer(uid);
      useChatStore.getState().removeGroupMeetingParticipant(uid);
    });

    chatRealtime.on('group-call:removed', () => {
      this.cleanup();
      useChatStore.getState().setActiveGroupMeeting(null);
    });

    chatRealtime.on('group-call:ended', () => {
      this.cleanup();
      useChatStore.getState().setActiveGroupMeeting(null);
    });
  }

  private async acquireMedia(callType: CallType): Promise<WebRtcMediaStreamLike | null> {
    if (this.localStream && this.localStream.getTracks().some((t) => t.readyState !== 'ended')) {
      const wantsVideo = callType === 'video';
      const hasVideo = this.localStream.getVideoTracks().length > 0;
      if (!wantsVideo || hasVideo) {
        return this.localStream;
      }
    }

    await requestPermission('microphone');
    if (callType === 'video') {
      await requestPermission('camera');
    }
    const bindings = getWebRtcBindings();
    if (!bindings) return null;

    try {
      const stream = await bindings.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video' ? { facingMode: 'user' } : false,
      });
      this.localStream = stream;
      this.notifyStreams();
      return stream;
    } catch {
      // If camera failed or was denied during a video call, fall back to audio-only so mic still works
      if (callType === 'video') {
        try {
          const audioOnly = await bindings.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          this.localStream = audioOnly;
          this.notifyStreams();
          return audioOnly;
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  private async getOrCreatePeer(callId: string, peerUserId: string, isGroup: boolean): Promise<RTCPeerConnectionLike | null> {
    const existing = this.peers.get(peerUserId);
    if (existing) {
      this.attachLocalTracksToPeer(existing);
      return existing;
    }

    const bindings = getWebRtcBindings();
    if (!bindings) return null;

    const iceServers = await chatApi.getIceServers();
    const pc = new bindings.RTCPeerConnection({ iceServers, iceCandidatePoolSize: 10 });

    this.attachLocalTracksToPeer(pc);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const sig = { type: 'candidate', candidate: this.serializeIceCandidate(ev.candidate) };
      this.sendSignalToPeer(callId, peerUserId, sig, isGroup);
    };

    const mergeRemoteTracks = (
      incomingStream?: WebRtcMediaStreamLike,
      incomingTrack?: WebRtcMediaTrackLike
    ) => {
      const current = this.remoteTracks.get(peerUserId) || [];
      const next = [...current];
      const pushTrack = (track?: WebRtcMediaTrackLike) => {
        if (!track) return;
        // Ensure incoming remote audio & video tracks are enabled for native playback/rendering
        try {
          track.enabled = true;
        } catch {
          // ignore read-only track property
        }
        const idx = next.findIndex((t) =>
          (t.id && track.id && t.id === track.id) || t === track
        );
        if (idx >= 0) {
          next[idx] = track;
        } else {
          // Replace older track of same kind if ended or if a new video/screen track arrived
          const sameKindIdx = next.findIndex(
            (t) => t.kind === track.kind && (t.readyState === 'ended' || (track.kind === 'video' && t.id !== track.id))
          );
          if (sameKindIdx >= 0) next[sameKindIdx] = track;
          else next.push(track);
        }
        track.onunmute = () => this.notifyStreams();
        track.onended = () => this.notifyStreams();
      };

      incomingStream?.getTracks?.().forEach((t) => pushTrack(t));
      pushTrack(incomingTrack);

      this.remoteTracks.set(peerUserId, next);

      // CRITICAL for react-native-webrtc Android/iOS:
      // 1. Prefer a native incomingStream that actually carries a live video track so SurfaceViewRenderer binds cleanly.
      // 2. NEVER overwrite an existing video-bearing remoteStream with a subsequent audio-only incomingStream!
      const existingStream = this.remoteStreams.get(peerUserId);
      const existingHasLiveVideo = Boolean(
        existingStream?.getVideoTracks?.().some((t) => t.readyState !== 'ended')
      );
      const incomingHasLiveVideo = Boolean(
        incomingStream?.getVideoTracks?.().some((t) => t.readyState !== 'ended') ||
          (incomingTrack?.kind === 'video' && incomingTrack.readyState !== 'ended')
      );

      let resolvedStream: WebRtcMediaStreamLike | undefined;
      if (Platform.OS !== 'web') {
        if (incomingStream && typeof incomingStream.toURL === 'function' && incomingStream.toURL()) {
          if (incomingHasLiveVideo || !existingHasLiveVideo) {
            resolvedStream = incomingStream;
          } else {
            // Keep existing video stream intact while ensuring the new audio track stays enabled on the peer
            resolvedStream = existingStream;
          }
        } else if (incomingHasLiveVideo && bindings.MediaStream && next.length > 0) {
          try {
            resolvedStream = new bindings.MediaStream(next);
          } catch {
            resolvedStream = existingStream || incomingStream;
          }
        } else {
          resolvedStream = existingStream || incomingStream;
        }
      } else if (bindings.MediaStream && next.length > 0) {
        try {
          resolvedStream = new bindings.MediaStream(next);
        } catch {
          resolvedStream = incomingStream || existingStream;
        }
      } else {
        resolvedStream = incomingStream || existingStream;
      }

      if (resolvedStream) {
        this.remoteStreams.set(peerUserId, resolvedStream);
        this.notifyStreams();
        if (!isGroup && useChatStore.getState().activeCall) {
          const active = useChatStore.getState().activeCall!;
          getInCallManager()?.setForceSpeakerphoneOn(active.isSpeakerOn);
          getInCallManager()?.setMicrophoneMute(active.isMuted);
          useChatStore.getState().patchActiveCall({
            status: 'connected',
            startedAt: active.startedAt || Date.now(),
          });
        }
      }
    };

    pc.ontrack = (ev) => mergeRemoteTracks(ev.streams?.[0], ev.track);
    pc.onaddstream = (ev) => mergeRemoteTracks(ev.stream, undefined);
    pc.onremovetrack = (ev) => {
      const removed = (ev as unknown as { track?: WebRtcMediaTrackLike })?.track;
      if (!removed) return;
      const current = this.remoteTracks.get(peerUserId) || [];
      this.remoteTracks.set(
        peerUserId,
        current.filter((t) => t !== removed && (!removed.id || t.id !== removed.id))
      );
      this.notifyStreams();
    };

    const markConnectedIfReady = () => {
      const state = pc.connectionState || pc.iceConnectionState;
      if (!isGroup && (state === 'connected' || state === 'completed')) {
        const active = useChatStore.getState().activeCall;
        if (active) {
          getInCallManager()?.setForceSpeakerphoneOn(active.isSpeakerOn);
          getInCallManager()?.setMicrophoneMute(active.isMuted);
          useChatStore.getState().patchActiveCall({
            status: 'connected',
            startedAt: active.startedAt || Date.now(),
          });
        }
      } else if (state === 'failed') {
        const active = useChatStore.getState().activeCall;
        if (active && active.callId === callId && active.direction === 'outgoing') {
          void this.createOfferForPeer(callId, peerUserId, isGroup, true);
        }
      }
    };
    pc.onconnectionstatechange = markConnectedIfReady;
    pc.oniceconnectionstatechange = markConnectedIfReady;

    this.peers.set(peerUserId, pc);
    return pc;
  }

  private normalizeRemoteSdp(signal: Record<string, unknown>): { type: string; sdp: string } | null {
    const rawType = typeof signal.type === 'string' ? signal.type : '';
    if (typeof signal.sdp === 'string' && signal.sdp.length > 0) {
      return { type: rawType || 'offer', sdp: signal.sdp };
    }
    if (signal.sdp && typeof signal.sdp === 'object') {
      const nested = signal.sdp as Record<string, unknown>;
      if (typeof nested.sdp === 'string' && nested.sdp.length > 0) {
        return {
          type: typeof nested.type === 'string' ? nested.type : rawType || 'offer',
          sdp: nested.sdp,
        };
      }
    }
    return null;
  }

  private async createOfferForPeer(callId: string, peerUserId: string, isGroup: boolean, iceRestart = false) {
    const activeCall = useChatStore.getState().activeCall;
    const activeMeeting = useChatStore.getState().activeGroupMeeting;
    const callType: CallType = activeCall?.callType || activeMeeting?.callType || 'audio';
    if (!this.localStream) {
      await this.acquireMedia(callType);
    }

    const pc = await this.getOrCreatePeer(callId, peerUserId, isGroup);
    if (!pc) return;
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        ...(iceRestart ? { iceRestart: true } : {}),
      });
      await pc.setLocalDescription(offer);
      const serialized = this.serializeSessionDesc(offer);
      this.sendSignalToPeer(callId, peerUserId, serialized, isGroup);
    } catch {
      // ignore transient SDP negotiation failure
    }
  }

  private async handleIncomingSignal(
    callId: string,
    peerUserId: string,
    signal: Record<string, unknown>,
    isGroup: boolean
  ) {
    const bindings = getWebRtcBindings();
    if (!bindings) return;

    const activeCall = useChatStore.getState().activeCall;
    const activeMeeting = useChatStore.getState().activeGroupMeeting;
    const callType: CallType = activeCall?.callType || activeMeeting?.callType || 'audio';

    // Handle explicit callee-ready ping from remote peer so caller/host immediately sends/re-sends SDP offer
    if (signal.type === 'callee-ready') {
      if (activeCall && activeCall.callId === callId && activeCall.direction === 'outgoing' && !this.answeredPeers.has(peerUserId)) {
        if (this.ringingPollTimer) {
          clearInterval(this.ringingPollTimer);
          this.ringingPollTimer = null;
        }
        useChatStore.getState().patchActiveCall({
          status: 'connecting',
          startedAt: activeCall.startedAt || Date.now(),
        });
        await this.createOfferForPeer(callId, peerUserId, isGroup);
      } else if (isGroup && activeMeeting && activeMeeting.callId === callId && !this.peers.has(peerUserId)) {
        await this.createOfferForPeer(callId, peerUserId, true);
      }
      return;
    }

    if (signal.type === 'offer' && !this.localStream) {
      await this.acquireMedia(callType);
    }

    const pc = await this.getOrCreatePeer(callId, peerUserId, isGroup);
    if (!pc) return;

    const addSingleCandidate = async (cand: Record<string, unknown>) => {
      if (!cand) return;
      if (!pc.remoteDescription) {
        const list = this.pendingCandidates.get(peerUserId) || [];
        list.push(cand);
        this.pendingCandidates.set(peerUserId, list);
        return;
      }
      try {
        await pc.addIceCandidate(new bindings.RTCIceCandidate(cand));
      } catch {
        const list = this.pendingCandidates.get(peerUserId) || [];
        list.push(cand);
        this.pendingCandidates.set(peerUserId, list);
      }
    };

    try {
      if (signal.type === 'offer') {
        const normalized = this.normalizeRemoteSdp(signal);
        if (!normalized) return;
        if (this.calleeReadyRetryTimer) {
          clearTimeout(this.calleeReadyRetryTimer);
          this.calleeReadyRetryTimer = null;
        }
        const sdpKey = `offer:${normalized.sdp}`;
        if (this.lastRemoteSdp.get(peerUserId) === sdpKey) {
          return;
        }
        // Polite-peer glare resolution if both sides created an offer simultaneously
        if (pc.signalingState && pc.signalingState !== 'stable') {
          const myId = useAppStore.getState().user?.id || '';
          const isPolite = myId > peerUserId;
          if (!isPolite) return;
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        this.lastRemoteSdp.set(peerUserId, sdpKey);
        this.attachLocalTracksToPeer(pc);
        await pc.setRemoteDescription(new bindings.RTCSessionDescription(normalized));
        const queued = this.pendingCandidates.get(peerUserId) || [];
        this.pendingCandidates.delete(peerUserId);
        for (const c of queued) {
          await pc.addIceCandidate(new bindings.RTCIceCandidate(c)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const serialized = this.serializeSessionDesc(answer);
        this.sendSignalToPeer(callId, peerUserId, serialized, isGroup);
      } else if (signal.type === 'answer') {
        const normalized = this.normalizeRemoteSdp(signal);
        if (!normalized || pc.signalingState === 'stable') return;
        const sdpKey = `answer:${normalized.sdp}`;
        if (this.lastRemoteSdp.get(peerUserId) === sdpKey) return;
        this.lastRemoteSdp.set(peerUserId, sdpKey);
        this.answeredPeers.add(peerUserId);
        if (this.offerRetryTimer) {
          clearTimeout(this.offerRetryTimer);
          this.offerRetryTimer = null;
        }
        await pc.setRemoteDescription(new bindings.RTCSessionDescription(normalized));
        const queued = this.pendingCandidates.get(peerUserId) || [];
        this.pendingCandidates.delete(peerUserId);
        for (const c of queued) {
          await pc.addIceCandidate(new bindings.RTCIceCandidate(c)).catch(() => {});
        }
      } else if (signal.type === 'candidates' && Array.isArray(signal.candidates)) {
        for (const cand of signal.candidates) {
          if (cand && typeof cand === 'object') {
            await addSingleCandidate(cand as Record<string, unknown>);
          }
        }
      } else if (signal.candidate && typeof signal.candidate === 'object') {
        await addSingleCandidate(signal.candidate as Record<string, unknown>);
      }
    } catch {
      // ignore malformed signal
    }
  }

  private startCallLoops(callId: string) {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      void chatApi.heartbeatCall(callId).catch(() => {});
    }, 15000);

    // Serverless-safe WebRTC signal & media-state polling fallback (survives Pusher blips & >10KB SDPs)
    if (this.signalPollTimer) clearInterval(this.signalPollTimer);
    this.lastSignalCursor = undefined;
    this.seenSignalIds.clear();
    this.signalPollInFlight = false;

    const pollSignalsOnce = async () => {
      if (this.signalPollInFlight) return;
      const curStore = useChatStore.getState();
      const curCall = curStore.activeCall;
      const curMeeting = curStore.activeGroupMeeting;
      const activeId = curCall?.callId || curMeeting?.callId;
      if (!activeId || activeId !== callId) {
        if (this.signalPollTimer) {
          clearInterval(this.signalPollTimer);
          this.signalPollTimer = null;
        }
        return;
      }
      this.signalPollInFlight = true;
      try {
        const res = await chatApi.getCallSignals(callId, this.lastSignalCursor);

        // Authoritative serverless call-termination detection (if Pusher drops `call:ended`)
        const remoteStatus = String(res.callStatus || '').toUpperCase();
        if (['ENDED', 'CANCELLED', 'REJECTED', 'MISSED'].includes(remoteStatus)) {
          const active = useChatStore.getState().activeCall;
          if (active && active.callId === callId) {
            const durationSeconds = active.startedAt
              ? Math.max(0, Math.round((Date.now() - active.startedAt) / 1000))
              : 0;
            this.cleanup();
            useChatStore.getState().setActiveCall(null);
            useChatStore.getState().setPostCallSummary({
              name: active.targetName,
              avatarUrl: active.targetAvatar,
              callType: active.callType,
              durationSeconds,
              status: remoteStatus.toLowerCase(),
              targetUserId: active.targetUserId,
              threadId: active.threadId,
            });
          } else if (useChatStore.getState().activeGroupMeeting?.callId === callId) {
            this.cleanup();
            useChatStore.getState().setActiveGroupMeeting(null);
          }
          return;
        }

        const signals = Array.isArray(res.signals) ? (res.signals as Record<string, unknown>[]) : [];
        const mediaStates = Array.isArray(res.mediaStates) ? (res.mediaStates as Record<string, unknown>[]) : [];
        const chatMessages = Array.isArray(res.chatMessages) ? (res.chatMessages as Record<string, unknown>[]) : [];
        const isGroup = Boolean(curMeeting && !curCall);
        const myId = useAppStore.getState().user?.id || '';

        for (const ev of signals) {
          const id = String(ev.id || '');
          if (id && this.seenSignalIds.has(id)) continue;
          if (id) this.seenSignalIds.add(id);
          if (typeof ev.createdAt === 'string') {
            this.lastSignalCursor = ev.createdAt;
          }
          const fromUserId = String(ev.fromUserId || ev.senderId || '');
          const sig = ev.signal as Record<string, unknown> | undefined;
          if (fromUserId && sig) {
            await this.handleIncomingSignal(callId, fromUserId, sig, isGroup);
          }
        }

        for (const ms of mediaStates) {
          const id = String(ms.id || '');
          if (id && this.seenSignalIds.has(id)) continue;
          if (id) this.seenSignalIds.add(id);
          if (typeof ms.createdAt === 'string') {
            this.lastSignalCursor = ms.createdAt;
          }
          const active = useChatStore.getState().activeCall;
          const meeting = useChatStore.getState().activeGroupMeeting;
          const mType = String(ms.type || '');
          const isActive = Boolean(ms.active);
          if (active && active.callId === callId) {
            if (mType === 'hold' || mType === 'call-hold') {
              useChatStore.getState().patchActiveCall({ remoteOnHold: isActive });
            } else if (mType === 'screen-share') {
              useChatStore.getState().patchActiveCall({
                remoteScreenSharing: isActive,
                remoteScreenShareName: isActive
                  ? String(ms.fromUserName || active.targetName || 'Colleague')
                  : null,
              });
            }
          } else if (meeting && meeting.callId === callId && mType === 'screen-share') {
            const fromUid = String(ms.fromUserId || '');
            const existing = meeting.participants.find((p) => p.userId === fromUid);
            if (existing) {
              useChatStore.getState().upsertGroupMeetingParticipant({
                ...existing,
                isScreenSharing: isActive,
              });
            }
          }
        }

        for (const cm of chatMessages) {
          const id = String(cm.id || '');
          if (id && this.seenSignalIds.has(`chat:${id}`)) continue;
          if (id) this.seenSignalIds.add(`chat:${id}`);
          if (typeof cm.createdAt === 'string') {
            this.lastSignalCursor = cm.createdAt;
          }
          const content = typeof cm.content === 'string' ? cm.content.trim() : '';
          if (!content) continue;
          const senderId = String(cm.senderId || '');
          useChatStore.getState().appendInCallMessage({
            id: id || `callmsg_${Date.now()}`,
            callId,
            senderId,
            senderName: String(cm.senderName || 'Colleague'),
            senderAvatar: extractAvatarUrl(cm),
            content,
            createdAt: typeof cm.createdAt === 'string' ? cm.createdAt : new Date().toISOString(),
            mine: Boolean(myId && senderId === myId),
          });
        }
      } catch {
        // ignore transient polling error
      } finally {
        this.signalPollInFlight = false;
      }
    };

    void pollSignalsOnce();
    this.signalPollTimer = setInterval(() => {
      void pollSignalsOnce();
    }, 900);

    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = setInterval(async () => {
      const firstPc = this.peers.values().next().value;
      if (!firstPc?.getStats) return;
      try {
        const stats = await firstPc.getStats();
        let rttMs: number | null = null;
        const values = stats instanceof Map ? Array.from(stats.values()) : Object.values(stats);
        for (const report of values) {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
            break;
          }
        }
        if (rttMs !== null) {
          const networkQuality = rttMs < 120 ? 'excellent' : rttMs < 280 ? 'good' : 'poor';
          useChatStore.getState().patchActiveCall({ rttMs, networkQuality });
        }
      } catch {
        // ignore stats errors
      }
    }, 4500);
  }

  public async startDirectCall(params: {
    targetUserId: string;
    targetName: string;
    targetAvatar: string | null;
    callType: CallType;
    threadId?: string | null;
    initialMuted?: boolean;
    initialCameraOff?: boolean;
    initialFrontCamera?: boolean;
    initialSpeakerOn?: boolean;
  }) {
    this.bindSignalingListeners();
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // Seamlessly promote warmed pre-call preview stream if present
    if (this.previewStream && this.previewStream.getTracks().some((t) => t.readyState !== 'ended')) {
      const wantsVideo = params.callType === 'video';
      const hasVideo = this.previewStream.getVideoTracks().length > 0;
      if (!wantsVideo || hasVideo) {
        this.localStream = this.previewStream;
        this.previewStream = null;
        this.notifyStreams();
      } else {
        this.releasePreviewMedia();
        await this.acquireMedia(params.callType);
      }
    } else {
      await this.acquireMedia(params.callType);
    }

    const startMuted = Boolean(params.initialMuted);
    const startCameraOff = params.callType === 'audio' ? true : Boolean(params.initialCameraOff);
    const startFront = params.initialFrontCamera !== false;
    const startSpeaker = params.initialSpeakerOn !== undefined ? params.initialSpeakerOn : params.callType === 'video';

    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !startMuted;
    });
    this.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = !startCameraOff;
    });

    getInCallManager()?.start({ media: params.callType });
    getInCallManager()?.setForceSpeakerphoneOn(startSpeaker);
    getInCallManager()?.setMicrophoneMute(startMuted);
    startNativeCallForegroundService(callId, params.targetName, params.callType);

    useChatStore.getState().setActiveCall({
      callId,
      callType: params.callType,
      direction: 'outgoing',
      status: 'ringing',
      threadId: params.threadId || null,
      targetUserId: params.targetUserId,
      targetName: params.targetName,
      targetAvatar: params.targetAvatar,
      startedAt: null,
      isMuted: startMuted,
      isCameraOff: startCameraOff,
      isSpeakerOn: startSpeaker,
      isOnHold: false,
      remoteOnHold: false,
      isFrontCamera: startFront,
      networkQuality: 'excellent',
      rttMs: null,
      reconnectingCountdown: null,
      extraPeers: [],
      isScreenSharing: false,
      remoteScreenSharing: false,
      remoteScreenShareName: null,
    });

    try {
      const res = await chatApi.inviteCall({
        targetUserId: params.targetUserId,
        callType: params.callType,
        callId,
        threadId: params.threadId,
      });
      const data = (res.data || res) as Record<string, unknown>;
      const resolvedCallId = typeof data.callId === 'string' ? data.callId : callId;
      useChatStore.getState().patchActiveCall({ callId: resolvedCallId });
      this.startCallLoops(resolvedCallId);

      // Serverless safety net: poll call status every 2s while ringing in case Pusher drops `call:accepted`
      if (this.ringingPollTimer) clearInterval(this.ringingPollTimer);
      this.ringingPollTimer = setInterval(async () => {
        const cur = useChatStore.getState().activeCall;
        if (!cur || cur.callId !== resolvedCallId || cur.status !== 'ringing') {
          if (this.ringingPollTimer) {
            clearInterval(this.ringingPollTimer);
            this.ringingPollTimer = null;
          }
          return;
        }
        try {
          const stRes = await chatApi.getCallStatus(resolvedCallId);
          const stData = (stRes.data || stRes) as Record<string, unknown>;
          const st = String(stData.status || '').toLowerCase();
          if (st === 'connected' || st === 'active') {
            if (this.ringingPollTimer) {
              clearInterval(this.ringingPollTimer);
              this.ringingPollTimer = null;
            }
            useChatStore.getState().patchActiveCall({
              status: 'connecting',
              startedAt: cur.startedAt || Date.now(),
            });
            const key = `${resolvedCallId}:${cur.targetUserId}`;
            if (!this.offeredPeers.has(key)) {
              this.offeredPeers.add(key);
              await this.createOfferForPeer(resolvedCallId, cur.targetUserId, false);
            }
          } else if (st === 'ended' || st === 'rejected' || st === 'missed' || st === 'cancelled') {
            if (this.ringingPollTimer) {
              clearInterval(this.ringingPollTimer);
              this.ringingPollTimer = null;
            }
            this.cleanup();
            useChatStore.getState().setActiveCall(null);
          }
        } catch {
          // ignore transient poll error
        }
      }, 2000);
    } catch (e) {
      this.cleanup();
      useChatStore.getState().setActiveCall(null);
      useChatStore.getState().setBusyNotice({
        targetName: params.targetName,
        targetAvatar: params.targetAvatar,
        reason: e instanceof Error ? e.message : 'Unable to place call.',
      });
    }
  }

  public async acceptIncomingCall(incoming: IncomingCallPayload) {
    this.bindSignalingListeners();
    useChatStore.getState().setIncomingCall(null);
    void dismissIncomingCallLocalNotification(incoming.callId);

    if (incoming.isGroupCall && incoming.groupId) {
      await this.joinGroupMeeting({
        callId: incoming.callId,
        groupId: incoming.groupId,
        groupName: incoming.groupName || 'Group Meeting',
        groupAvatarUrl: incoming.groupAvatarUrl || null,
        callType: incoming.callType,
      });
      return;
    }

    await this.acquireMedia(incoming.callType);
    getInCallManager()?.start({ media: incoming.callType });
    getInCallManager()?.setForceSpeakerphoneOn(incoming.callType === 'video');
    getInCallManager()?.setMicrophoneMute(false);
    startNativeCallForegroundService(incoming.callId, incoming.callerName, incoming.callType);

    useChatStore.getState().setActiveCall({
      callId: incoming.callId,
      callType: incoming.callType,
      direction: 'incoming',
      status: 'connecting',
      threadId: incoming.threadId || null,
      targetUserId: incoming.callerId,
      targetName: incoming.callerName,
      targetAvatar: incoming.callerAvatar,
      startedAt: Date.now(),
      isMuted: false,
      isCameraOff: incoming.callType === 'audio',
      isSpeakerOn: incoming.callType === 'video',
      isOnHold: false,
      remoteOnHold: false,
      isFrontCamera: true,
      networkQuality: 'excellent',
      rttMs: null,
      reconnectingCountdown: null,
      extraPeers: [],
      isScreenSharing: false,
      remoteScreenSharing: false,
      remoteScreenShareName: null,
    });

    // Pre-create PeerConnection BEFORE telling server we accepted so incoming offer never races!
    await this.getOrCreatePeer(incoming.callId, incoming.callerId, false);

    if (incoming.isMidCallInvite) {
      await chatApi.acceptCallInvitation(incoming.callId).catch(() => {});
    } else {
      await chatApi.acceptCall(incoming.callId).catch(() => {});
    }
    this.startCallLoops(incoming.callId);

    // Explicitly ping caller that callee PeerConnection is live & ready for SDP offer
    this.sendSignalToPeer(incoming.callId, incoming.callerId, { type: 'callee-ready' }, false);
    if (this.calleeReadyRetryTimer) clearTimeout(this.calleeReadyRetryTimer);
    this.calleeReadyRetryTimer = setTimeout(() => {
      const cur = useChatStore.getState().activeCall;
      const pc = this.peers.get(incoming.callerId);
      if (cur && cur.callId === incoming.callId && pc && !pc.remoteDescription) {
        this.sendSignalToPeer(incoming.callId, incoming.callerId, { type: 'callee-ready' }, false);
      }
    }, 2000);
  }

  public async rejectIncomingCall(incoming: IncomingCallPayload) {
    useChatStore.getState().setIncomingCall(null);
    void dismissIncomingCallLocalNotification(incoming.callId);
    chatRealtime.emitCallEvent('call:reject', { callId: incoming.callId, targetUserId: incoming.callerId });
    await chatApi.rejectCall(incoming.callId, 'declined').catch(() => {});
  }

  public async hangupDirectCall() {
    const call = useChatStore.getState().activeCall;
    if (!call) return;
    const durationSeconds = call.startedAt ? Math.max(0, Math.round((Date.now() - call.startedAt) / 1000)) : 0;
    const summary = {
      name: call.targetName,
      avatarUrl: call.targetAvatar,
      callType: call.callType,
      durationSeconds,
      status: call.status === 'ringing' ? 'cancelled' : 'completed',
      targetUserId: call.targetUserId,
      threadId: call.threadId,
    };

    if (call.status === 'ringing' && call.direction === 'outgoing') {
      chatRealtime.emitCallEvent('call:cancel', { callId: call.callId, targetUserId: call.targetUserId });
      await chatApi.cancelCall(call.callId).catch(() => {});
    } else {
      chatRealtime.emitCallEvent('call:hangup', { callId: call.callId, targetUserId: call.targetUserId, durationSeconds });
      await chatApi.endCall(call.callId, { durationSeconds }).catch(() => {});
    }

    this.cleanup();
    useChatStore.getState().setActiveCall(null);
    useChatStore.getState().setPostCallSummary(summary);
  }

  public async startGroupMeeting(params: {
    groupId: string;
    groupName: string;
    groupAvatarUrl: string | null;
    callType: CallType;
  }) {
    this.bindSignalingListeners();
    const callId = `meet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await this.acquireMedia(params.callType);
    getInCallManager()?.start({ media: params.callType });
    getInCallManager()?.setForceSpeakerphoneOn(true);
    startNativeCallForegroundService(callId, params.groupName, params.callType);

    const myId = useAppStore.getState().user?.id || '';
    useChatStore.getState().setActiveGroupMeeting({
      callId,
      groupId: params.groupId,
      groupName: params.groupName,
      groupAvatarUrl: params.groupAvatarUrl,
      callType: params.callType,
      creatorId: myId,
      isHost: true,
      startedAt: Date.now(),
      isMuted: false,
      isCameraOff: params.callType === 'audio',
      isSpeakerOn: true,
      isFrontCamera: true,
      spotlightUserId: null,
      participants: [],
    });

    await chatApi.startGroupMeeting({ groupId: params.groupId, callId, callType: params.callType }).catch(() => {});
    this.startCallLoops(callId);
    chatRealtime.emitCallEvent('group-call:start', { groupId: params.groupId, callId, callType: params.callType });
  }

  public async joinGroupMeeting(params: {
    callId: string;
    groupId: string;
    groupName: string;
    groupAvatarUrl: string | null;
    callType: CallType;
  }) {
    this.bindSignalingListeners();
    await this.acquireMedia(params.callType);
    getInCallManager()?.start({ media: params.callType });
    getInCallManager()?.setForceSpeakerphoneOn(true);
    startNativeCallForegroundService(params.callId, params.groupName, params.callType);

    const res = await chatApi.joinGroupMeeting(params.callId, params.groupId).catch(() => ({} as Record<string, unknown>));
    const participantsRaw = Array.isArray(res.participants) ? (res.participants as Record<string, unknown>[]) : [];
    const myId = useAppStore.getState().user?.id || '';

    const otherParticipants = participantsRaw
      .filter((p) => String(p.userId || p.id) !== myId)
      .map((p) => ({
        userId: String(p.userId || p.id),
        name: String(p.name || 'Colleague'),
        avatarUrl: extractAvatarUrl(p),
        isMuted: Boolean(p.isMuted),
        isCameraOff: Boolean(p.isCameraOff),
        isScreenSharing: Boolean(p.isScreenSharing),
        isSpeaking: Boolean(p.isSpeaking),
      }));

    useChatStore.getState().setActiveGroupMeeting({
      callId: params.callId,
      groupId: params.groupId,
      groupName: params.groupName,
      groupAvatarUrl: params.groupAvatarUrl,
      callType: params.callType,
      creatorId: String(res.creatorId || ''),
      isHost: Boolean(res.isHost || res.creatorId === myId),
      startedAt: Date.now(),
      isMuted: false,
      isCameraOff: params.callType === 'audio',
      isSpeakerOn: true,
      isFrontCamera: true,
      spotlightUserId: null,
      participants: otherParticipants,
    });

    this.startCallLoops(params.callId);
    for (const peer of otherParticipants) {
      this.sendSignalToPeer(params.callId, peer.userId, { type: 'callee-ready' }, true);
    }
    chatRealtime.emitCallEvent('group-call:join', { callId: params.callId, groupId: params.groupId });
  }

  public async leaveGroupMeeting(endForEveryone = false) {
    const meeting = useChatStore.getState().activeGroupMeeting;
    if (!meeting) return;
    if (endForEveryone && meeting.isHost) {
      chatRealtime.emitCallEvent('group-call:end', { callId: meeting.callId });
      await chatApi.endGroupMeeting(meeting.callId).catch(() => {});
    } else {
      chatRealtime.emitCallEvent('group-call:leave', { callId: meeting.callId, groupId: meeting.groupId });
      await chatApi.leaveGroupMeeting(meeting.callId).catch(() => {});
    }
    this.cleanup();
    useChatStore.getState().setActiveGroupMeeting(null);
  }

  public toggleMute() {
    const store = useChatStore.getState();
    const next = store.activeCall ? !store.activeCall.isMuted : store.activeGroupMeeting ? !store.activeGroupMeeting.isMuted : false;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    getInCallManager()?.setMicrophoneMute(next);
    if (store.activeCall) {
      store.patchActiveCall({ isMuted: next });
      void chatApi.sendCallMediaState(store.activeCall.callId, { type: 'mute', active: next }).catch(() => {});
    } else if (store.activeGroupMeeting) {
      store.patchActiveGroupMeeting({ isMuted: next });
      void chatApi.sendGroupMeetingMediaState(store.activeGroupMeeting.callId, { isMuted: next }).catch(() => {});
    }
  }

  public toggleCamera() {
    const store = useChatStore.getState();
    const nextOff = store.activeCall ? !store.activeCall.isCameraOff : store.activeGroupMeeting ? !store.activeGroupMeeting.isCameraOff : false;
    this.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    if (store.activeCall) {
      store.patchActiveCall({ isCameraOff: nextOff });
      void chatApi.sendCallMediaState(store.activeCall.callId, { type: 'video', active: !nextOff }).catch(() => {});
    } else if (store.activeGroupMeeting) {
      store.patchActiveGroupMeeting({ isCameraOff: nextOff });
      void chatApi.sendGroupMeetingMediaState(store.activeGroupMeeting.callId, { isCameraOff: nextOff }).catch(() => {});
    }
  }

  public flipCamera() {
    this.localStream?.getVideoTracks().forEach((t) => {
      t._switchCamera?.();
    });
    const store = useChatStore.getState();
    if (store.activeCall) store.patchActiveCall({ isFrontCamera: !store.activeCall.isFrontCamera });
    if (store.activeGroupMeeting) store.patchActiveGroupMeeting({ isFrontCamera: !store.activeGroupMeeting.isFrontCamera });
  }

  public toggleSpeaker() {
    const store = useChatStore.getState();
    const next = store.activeCall ? !store.activeCall.isSpeakerOn : store.activeGroupMeeting ? !store.activeGroupMeeting.isSpeakerOn : true;
    getInCallManager()?.setForceSpeakerphoneOn(next);
    if (store.activeCall) store.patchActiveCall({ isSpeakerOn: next });
    if (store.activeGroupMeeting) store.patchActiveGroupMeeting({ isSpeakerOn: next });
  }

  public toggleHold() {
    const call = useChatStore.getState().activeCall;
    if (!call) return;
    const next = !call.isOnHold;
    this.localStream?.getTracks().forEach((t) => {
      t.enabled = !next;
    });
    useChatStore.getState().patchActiveCall({ isOnHold: next });
    void chatApi.sendCallMediaState(call.callId, { type: 'hold', active: next }).catch(() => {});
  }

  public async toggleScreenShare(): Promise<{ active: boolean; error?: string }> {
    const store = useChatStore.getState();
    const call = store.activeCall;
    const meeting = store.activeGroupMeeting;
    if (!call && !meeting) return { active: false };

    const currentlySharing = Boolean(call ? call.isScreenSharing : meeting?.isScreenSharing);

    const stopShare = async () => {
      this.screenStream?.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.screenStream = null;

      let camTrack = this.localStream?.getVideoTracks()?.find((t) => t.readyState !== 'ended') ?? null;
      // If Android MediaProjection paused/ended our camera track during screen share, re-acquire camera for video calls
      const currentCall = useChatStore.getState().activeCall;
      const currentMeeting = useChatStore.getState().activeGroupMeeting;
      const wantsCamera =
        (currentCall && currentCall.callType === 'video' && !currentCall.isCameraOff) ||
        (currentMeeting && currentMeeting.callType === 'video' && !currentMeeting.isCameraOff);
      if (!camTrack && wantsCamera) {
        const bindings = getWebRtcBindings();
        try {
          const fresh = await bindings?.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: (currentCall?.isFrontCamera ?? currentMeeting?.isFrontCamera ?? true) ? 'user' : 'environment' },
          });
          const freshTrack = fresh?.getVideoTracks()?.[0] ?? null;
          if (freshTrack) {
            this.localStream?.addTrack?.(freshTrack);
            camTrack = freshTrack;
          }
        } catch {
          // ignore if camera unavailable
        }
      }

      const stopCallId = currentCall?.callId || currentMeeting?.callId || '';
      const stopIsGroup = Boolean(currentMeeting && !currentCall);
      for (const [peerId, pc] of this.peers.entries()) {
        const sender = pc.getSenders?.().find((s) => s.track?.kind === 'video');
        if (sender?.replaceTrack) {
          await sender.replaceTrack(camTrack).catch(() => {});
          if (stopCallId && pc.signalingState === 'stable') {
            await this.createOfferForPeer(stopCallId, peerId, stopIsGroup);
          }
        }
      }

      this.notifyStreams();
      const latest = useChatStore.getState();
      if (latest.activeCall) {
        latest.patchActiveCall({ isScreenSharing: false });
        chatRealtime.emitCallEvent('call:media-state', {
          callId: latest.activeCall.callId,
          targetUserId: latest.activeCall.targetUserId,
          type: 'screen-share',
          active: false,
        });
        void chatApi
          .sendCallMediaState(latest.activeCall.callId, { type: 'screen-share', active: false })
          .catch(() => {});
      } else if (latest.activeGroupMeeting) {
        latest.patchActiveGroupMeeting({ isScreenSharing: false });
        void chatApi
          .sendGroupMeetingMediaState(latest.activeGroupMeeting.callId, { isScreenSharing: false })
          .catch(() => {});
      }
      return { active: false };
    };

    if (currentlySharing) {
      return stopShare();
    }

    const bindings = getWebRtcBindings();
    const getDisplayMedia =
      bindings?.mediaDevices?.getDisplayMedia
        ? bindings.mediaDevices.getDisplayMedia.bind(bindings.mediaDevices)
        : Platform.OS === 'web'
          ? (navigator?.mediaDevices as unknown as {
              getDisplayMedia?: (c?: Record<string, unknown>) => Promise<WebRtcMediaStreamLike>;
            })?.getDisplayMedia?.bind(navigator.mediaDevices)
          : undefined;

    if (!getDisplayMedia) {
      return {
        active: false,
        error: isExpoGo()
          ? 'Screen sharing is unavailable in Expo Go. Install the Master HRMS native Android/iOS APK to share your screen.'
          : 'Screen sharing is not supported on this device runtime.',
      };
    }

    try {
      // Android 13+ requires POST_NOTIFICATIONS before starting MediaProjection foreground service
      if (Platform.OS === 'android') {
        await requestPermission('notifications').catch(() => {});
      }
      const displayStream = await getDisplayMedia({ video: true, audio: false });
      this.screenStream = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0] as
        | ({ enabled: boolean; stop: () => void; onended?: (() => void) | null })
        | undefined;
      if (screenTrack) {
        screenTrack.onended = () => {
          void stopShare();
        };
      }

      const activeCallId = call?.callId || meeting?.callId || '';
      const isGroup = Boolean(meeting && !call);

      for (const [peerId, pc] of this.peers.entries()) {
        const sender = pc.getSenders?.().find((s) => s.track?.kind === 'video');
        if (sender?.replaceTrack && screenTrack) {
          await sender.replaceTrack(screenTrack).catch(() => {});
          // Always renegotiate on native Android so the remote WebRTC decoder switches cleanly to MediaProjection stream
          if (activeCallId && pc.signalingState === 'stable') {
            await this.createOfferForPeer(activeCallId, peerId, isGroup);
          }
        } else if (screenTrack && typeof pc.addTrack === 'function') {
          pc.addTrack(screenTrack, displayStream);
          if (activeCallId) {
            await this.createOfferForPeer(activeCallId, peerId, isGroup);
          }
        }
      }

      this.notifyStreams();
      if (call) {
        store.patchActiveCall({ isScreenSharing: true, remoteScreenSharing: false, remoteScreenShareName: null });
        chatRealtime.emitCallEvent('call:media-state', {
          callId: call.callId,
          targetUserId: call.targetUserId,
          type: 'screen-share',
          active: true,
        });
        await chatApi
          .sendCallMediaState(call.callId, { type: 'screen-share', active: true })
          .catch(() => {});
        void chatApi
          .sendCallMediaState(call.callId, { type: 'video-mute', active: false })
          .catch(() => {});
      } else if (meeting) {
        store.patchActiveGroupMeeting({ isScreenSharing: true });
        await chatApi
          .sendGroupMeetingMediaState(meeting.callId, { isScreenSharing: true })
          .catch(() => {});
      }
      return { active: true };
    } catch (e) {
      return {
        active: false,
        error: e instanceof Error ? e.message : 'Screen sharing permission was cancelled.',
      };
    }
  }

  public async inviteColleague(
    targetUserId: string,
    meta?: { name?: string; avatarUrl?: string | null }
  ) {
    const store = useChatStore.getState();
    if (store.activeCall) {
      const call = store.activeCall;
      const res = await chatApi.inviteColleagueToCall(call.callId, targetUserId);
      const data = ((res.data || res) as Record<string, unknown>) || {};
      const invited = (data.invitedUser || data.participant || {}) as Record<string, unknown>;
      const resolvedId = String(invited.userId || invited.id || targetUserId);
      const existing =
        useChatStore
          .getState()
          .activeCall?.extraPeers.filter((p) => p.userId !== resolvedId) || [];
      useChatStore.getState().patchActiveCall({
        extraPeers: [
          ...existing,
          {
            userId: resolvedId,
            name: String(invited.fullName || invited.name || meta?.name || 'Colleague'),
            avatarUrl: extractAvatarUrl(invited) || meta?.avatarUrl || null,
            isMuted: false,
            isCameraOff: call.callType === 'audio',
            isScreenSharing: false,
            isSpeaking: false,
            status: 'invited',
          },
        ],
      });
      return res;
    } else if (store.activeGroupMeeting) {
      return chatApi.inviteToGroupMeeting(store.activeGroupMeeting.callId, [targetUserId]);
    }
    return null;
  }

  public async sendInCallChatMessage(content: string): Promise<boolean> {
    const trimmed = content.trim();
    const store = useChatStore.getState();
    const callId = store.activeCall?.callId || store.activeGroupMeeting?.callId;
    if (!trimmed || !callId) return false;

    const user = useAppStore.getState().user;
    const clientTempId = `callmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    store.appendInCallMessage({
      id: clientTempId,
      callId,
      senderId: user?.id || 'me',
      senderName: user?.fullName || 'You',
      senderAvatar: user?.avatarUrl || null,
      content: trimmed,
      createdAt: new Date().toISOString(),
      mine: true,
    });

    try {
      await chatApi.sendCallChatMessage(callId, trimmed, clientTempId);
      return true;
    } catch {
      return false;
    }
  }

  private closePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      this.peers.delete(peerId);
    }
    this.remoteStreams.delete(peerId);
    this.remoteTracks.delete(peerId);
    this.pendingCandidates.delete(peerId);
    this.lastRemoteSdp.delete(peerId);
    this.notifyStreams();
  }

  public cleanup() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ringingPollTimer) {
      clearInterval(this.ringingPollTimer);
      this.ringingPollTimer = null;
    }
    if (this.signalPollTimer) {
      clearInterval(this.signalPollTimer);
      this.signalPollTimer = null;
    }
    this.signalPollInFlight = false;
    this.lastSignalCursor = undefined;
    this.seenSignalIds.clear();
    if (this.offerRetryTimer) {
      clearTimeout(this.offerRetryTimer);
      this.offerRetryTimer = null;
    }
    if (this.calleeReadyRetryTimer) {
      clearTimeout(this.calleeReadyRetryTimer);
      this.calleeReadyRetryTimer = null;
    }
    for (const pc of this.peers.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    this.remoteStreams.clear();
    this.remoteTracks.clear();
    this.pendingCandidates.clear();
    this.offeredPeers.clear();
    this.answeredPeers.clear();
    this.lastRemoteSdp.clear();
    stopNativeCallForegroundService();
    useChatStore.getState().clearInCallMessages();
    this.screenStream?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    this.screenStream = null;
    this.localStream?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    this.localStream = null;
    try {
      getInCallManager()?.stop();
    } catch {
      // ignore
    }
    void dismissOngoingCallNotification();
    if (Platform.OS === 'web') {
      try {
        const doc = globalThis.document as unknown as {
          pictureInPictureElement?: unknown;
          exitPictureInPicture?: () => Promise<void>;
        } | undefined;
        if (doc?.pictureInPictureElement && doc.exitPictureInPicture) {
          void doc.exitPictureInPicture().catch(() => {});
        }
      } catch {
        // ignore
      }
    }
    this.notifyStreams();
  }
}

export const webrtcEngine = new WebRtcCallingEngine();
