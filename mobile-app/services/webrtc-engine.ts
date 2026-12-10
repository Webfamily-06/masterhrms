import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { chatApi } from '@/services/chat-api';
import { chatRealtime } from '@/services/chat-realtime';
import { isExpoGo, requestPermission } from '@/services/permissions';
import {
  dismissIncomingCallLocalNotification,
  dismissOngoingCallNotification,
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
  RTCPeerConnection: new (cfg: { iceServers: IceServerConfig[] }) => RTCPeerConnectionLike;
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
  getSenders?: () => Array<{
    track?: { id?: string; kind?: string } | null;
    replaceTrack?: (track: unknown) => Promise<void>;
  }>;
  createOffer: (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  createAnswer: (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  setLocalDescription: (desc: unknown) => Promise<void>;
  setRemoteDescription: (desc: unknown) => Promise<void>;
  addIceCandidate: (cand: unknown) => Promise<void>;
  getStats?: () => Promise<Map<string, Record<string, unknown>> | Record<string, Record<string, unknown>>>;
  close: () => void;
  onicecandidate: ((ev: { candidate?: Record<string, unknown> | null }) => void) | null;
  ontrack?: ((ev: { track?: WebRtcMediaTrackLike; streams?: WebRtcMediaStreamLike[] }) => void) | null;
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

  // Probe native bridge BEFORE requiring react-native-webrtc so restricted runtimes never throw
  const hasNativeWebRtc = Boolean(
    NativeModules?.WebRTCModule || TurboModuleRegistry?.get?.('WebRTCModule')
  );
  if (!hasNativeWebRtc) {
    return null;
  }

  try {
    // Lazy-loaded so Expo Go / Web never crash when native C++ WebRTC binary is absent
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rnWebRtc = require('react-native-webrtc') as NativeWebRtcBindings;
    if (rnWebRtc && typeof rnWebRtc.RTCPeerConnection === 'function') {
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
  private screenStream: WebRtcMediaStreamLike | null = null;
  private remoteStreams = new Map<string, WebRtcMediaStreamLike>();
  private remoteTracks = new Map<string, WebRtcMediaTrackLike[]>();
  private peers = new Map<string, RTCPeerConnectionLike>();
  private pendingCandidates = new Map<string, Array<Record<string, unknown>>>();
  private offeredPeers = new Set<string>();
  private lastRemoteSdp = new Map<string, string>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private streamListeners = new Set<StreamListener>();
  private signalingBound = false;

  private sendSignalToPeer(
    callId: string,
    peerUserId: string,
    signal: Record<string, unknown>,
    isGroup: boolean
  ) {
    // Use Socket.IO only when a live WebSocket is actually open; otherwise relay via REST + Pusher (Vercel serverless)
    if (chatRealtime.isSocketConnected()) {
      if (isGroup) {
        chatRealtime.emitCallEvent('group-call:signal', { callId, targetUserId: peerUserId, signal });
      } else {
        chatRealtime.emitCallEvent('call:signal', { callId, targetUserId: peerUserId, signal });
      }
      return;
    }
    if (isGroup) {
      void chatApi.signalGroupMeeting(callId, peerUserId, signal).catch(() => {});
    } else {
      void chatApi.sendCallSignal(callId, peerUserId, signal).catch(() => {});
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
    this.streamListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore
      }
    });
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
        }
      }
    };

    chatRealtime.on('call:accepted', (d) => void handleDirectAccepted(d));
    chatRealtime.on('call.accepted', (d) => void handleDirectAccepted(d));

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
    const pc = new bindings.RTCPeerConnection({ iceServers });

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
        const idx = next.findIndex((t) =>
          (t.id && track.id && t.id === track.id) || t === track
        );
        if (idx >= 0) {
          next[idx] = track;
        } else {
          // Replace older ended track of same kind so renegotiated screen/camera tracks take over cleanly
          const sameKindIdx = next.findIndex((t) => t.kind === track.kind && t.readyState === 'ended');
          if (sameKindIdx >= 0) next[sameKindIdx] = track;
          else next.push(track);
        }
        track.onunmute = () => this.notifyStreams();
        track.onended = () => this.notifyStreams();
      };

      incomingStream?.getTracks?.().forEach((t) => pushTrack(t));
      pushTrack(incomingTrack);

      this.remoteTracks.set(peerUserId, next);

      let resolvedStream: WebRtcMediaStreamLike | undefined;
      if (bindings.MediaStream && next.length > 0) {
        try {
          resolvedStream = new bindings.MediaStream(next);
        } catch {
          resolvedStream = incomingStream;
        }
      } else {
        resolvedStream = incomingStream;
      }

      if (resolvedStream) {
        this.remoteStreams.set(peerUserId, resolvedStream);
        this.notifyStreams();
        if (!isGroup && useChatStore.getState().activeCall) {
          useChatStore.getState().patchActiveCall({
            status: 'connected',
            startedAt: useChatStore.getState().activeCall?.startedAt || Date.now(),
          });
        }
      }
    };

    pc.ontrack = (ev) => mergeRemoteTracks(ev.streams?.[0], ev.track);
    pc.onaddstream = (ev) => mergeRemoteTracks(ev.stream, undefined);

    const markConnectedIfReady = () => {
      const state = pc.connectionState || pc.iceConnectionState;
      if (!isGroup && (state === 'connected' || state === 'completed')) {
        useChatStore.getState().patchActiveCall({
          status: 'connected',
          startedAt: useChatStore.getState().activeCall?.startedAt || Date.now(),
        });
      }
    };
    pc.onconnectionstatechange = markConnectedIfReady;
    pc.oniceconnectionstatechange = markConnectedIfReady;

    this.peers.set(peerUserId, pc);
    return pc;
  }

  private async createOfferForPeer(callId: string, peerUserId: string, isGroup: boolean) {
    const activeCall = useChatStore.getState().activeCall;
    const activeMeeting = useChatStore.getState().activeGroupMeeting;
    const callType: CallType = activeCall?.callType || activeMeeting?.callType || 'audio';
    if (!this.localStream) {
      await this.acquireMedia(callType);
    }

    const pc = await this.getOrCreatePeer(callId, peerUserId, isGroup);
    if (!pc) return;
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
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
    if (signal.type === 'offer' && !this.localStream) {
      await this.acquireMedia(callType);
    }

    const pc = await this.getOrCreatePeer(callId, peerUserId, isGroup);
    if (!pc) return;

    try {
      if (signal.type === 'offer') {
        const sdpKey = `offer:${String(signal.sdp || '')}`;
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
        await pc.setRemoteDescription(new bindings.RTCSessionDescription(signal));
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
        if (pc.signalingState === 'stable') return;
        const sdpKey = `answer:${String(signal.sdp || '')}`;
        if (this.lastRemoteSdp.get(peerUserId) === sdpKey) return;
        this.lastRemoteSdp.set(peerUserId, sdpKey);
        await pc.setRemoteDescription(new bindings.RTCSessionDescription(signal));
        const queued = this.pendingCandidates.get(peerUserId) || [];
        this.pendingCandidates.delete(peerUserId);
        for (const c of queued) {
          await pc.addIceCandidate(new bindings.RTCIceCandidate(c)).catch(() => {});
        }
      } else if (signal.candidate) {
        const cand = signal.candidate as Record<string, unknown>;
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
  }) {
    this.bindSignalingListeners();
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await this.acquireMedia(params.callType);
    getInCallManager()?.start({ media: params.callType });
    getInCallManager()?.setForceSpeakerphoneOn(params.callType === 'video');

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
      isMuted: false,
      isCameraOff: params.callType === 'audio',
      isSpeakerOn: params.callType === 'video',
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

    if (incoming.isMidCallInvite) {
      await chatApi.acceptCallInvitation(incoming.callId).catch(() => {});
    } else {
      await chatApi.acceptCall(incoming.callId).catch(() => {});
    }
    this.startCallLoops(incoming.callId);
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

    const res = await chatApi.joinGroupMeeting(params.callId, params.groupId).catch(() => ({} as Record<string, unknown>));
    const participantsRaw = Array.isArray(res.participants) ? (res.participants as Array<Record<string, unknown>>) : [];
    const myId = useAppStore.getState().user?.id || '';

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
      participants: participantsRaw
        .filter((p) => String(p.userId || p.id) !== myId)
        .map((p) => ({
          userId: String(p.userId || p.id),
          name: String(p.name || 'Colleague'),
          avatarUrl: extractAvatarUrl(p),
          isMuted: Boolean(p.isMuted),
          isCameraOff: Boolean(p.isCameraOff),
          isScreenSharing: Boolean(p.isScreenSharing),
          isSpeaking: Boolean(p.isSpeaking),
        })),
    });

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

      const camTrack = this.localStream?.getVideoTracks()?.[0] ?? null;
      for (const pc of this.peers.values()) {
        const sender = pc.getSenders?.().find((s) => s.track?.kind === 'video');
        if (sender?.replaceTrack) {
          await sender.replaceTrack(camTrack).catch(() => {});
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
        } else if (screenTrack && typeof pc.addTrack === 'function') {
          pc.addTrack(screenTrack, displayStream);
          if (activeCallId) {
            void this.createOfferForPeer(activeCallId, peerId, isGroup);
          }
        }
      }

      this.notifyStreams();
      if (call) {
        store.patchActiveCall({ isScreenSharing: true });
        chatRealtime.emitCallEvent('call:media-state', {
          callId: call.callId,
          targetUserId: call.targetUserId,
          type: 'screen-share',
          active: true,
        });
        await chatApi
          .sendCallMediaState(call.callId, { type: 'screen-share', active: true })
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
    this.lastRemoteSdp.clear();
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
