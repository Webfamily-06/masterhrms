"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowLeft,
  LogOut,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  StopCircle,
  UserPlus,
  PhoneOff,
  Maximize2,
  MoreHorizontal,
  Volume2,
  User,
  RefreshCw,
  AudioLines,
  Pause,
  Play,
  PictureInPicture2,
  Plus,
  Search,
  Send,
  Check,
  Loader2,
  Disc,
  Settings,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  type GridParticipant,
  getDeterministicInitials,
  getDeterministicAvatarColor,
} from "./adaptive-video-grid";
import type { ColleagueContact } from "./in-call-invite-modal";

export interface RoomChatMessageItem {
  id: string;
  senderId?: string;
  senderName: string;
  senderAvatar?: string | null;
  content: string;
  time: string;
  isLocal?: boolean;
}

export interface DreamsVideoCallScreenProps {
  targetName: string;
  targetAvatar?: string | null;
  targetPhone?: string | null;
  targetEmail?: string | null;
  targetDesignation?: string | null;
  currentUserId?: string | null;
  currentUserName?: string | null;
  currentUserAvatar?: string | null;
  currentUserDesignation?: string | null;
  callDurationSeconds: number;
  callStatus: "calling" | "ringing" | "connected" | "ended";
  networkQuality?: "excellent" | "good" | "poor";
  networkRttMs?: number;

  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  screenStream?: MediaStream | null;
  remoteScreenStream?: MediaStream | null;
  remotePresenterName?: string | null;
  localVideoRef?: React.RefObject<HTMLVideoElement | null>;
  remoteVideoRef?: React.RefObject<HTMLVideoElement | null>;
  remoteAudioRef?: React.RefObject<HTMLAudioElement | null>;
  participants?: GridParticipant[];
  activeSpeakerId?: string | null;

  isMuted: boolean;
  isVideoOff: boolean;
  remoteIsVideoOff?: boolean;
  isOnHold?: boolean;
  remoteIsOnHold?: boolean;
  remoteHoldByName?: string | null;
  isScreenSharing: boolean;
  remoteIsScreenSharing?: boolean;
  isCallFullscreen: boolean;
  isReconnecting?: boolean;
  peerReconnecting?: { graceSecondsRemaining: number } | null;

  // Extended Screenshot Features (Recording + Inline Invite + Live Room Chat)
  isRecording?: boolean;
  recordingSeconds?: number;
  onToggleRecording?: () => void;
  contacts?: ColleagueContact[];
  onInviteColleague?: (targetUserId: string) => Promise<boolean>;
  roomMessages?: RoomChatMessageItem[];
  onSendRoomMessage?: (text: string) => Promise<void> | void;
  onRoomTyping?: (isTyping: boolean) => void;
  isPeerTypingInRoom?: boolean;

  onToggleMute: () => void;
  onToggleHold?: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onToggleFullscreen: () => void;
  onMinimize: () => void;
  onTogglePiP?: () => void;
  onEndCall: () => void;
  onAddParticipant: () => void;
  onOpenSettings: () => void;
  onSwitchCamera?: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function RemoteStreamAudio({
  stream,
  audioRef,
}: {
  stream: MediaStream | null | undefined;
  audioRef?: React.RefObject<HTMLAudioElement | null>;
}) {
  const internalRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = internalRef.current;
    if (!el) return;
    if (stream && stream.getAudioTracks().length > 0) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = false;
      el.volume = 1;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream]);

  return (
    <audio
      ref={(el) => {
        internalRef.current = el;
        if (audioRef) {
          (audioRef as React.MutableRefObject<HTMLAudioElement | null>).current = el;
        }
        if (el && stream && stream.getAudioTracks().length > 0 && el.srcObject !== stream) {
          el.srcObject = stream;
          el.muted = false;
          el.volume = 1;
          el.play().catch(() => {});
        }
      }}
      autoPlay
      playsInline
      className="sr-only pointer-events-none"
    />
  );
}

export function DreamsVideoCallScreen({
  targetName,
  targetAvatar,
  targetDesignation,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  currentUserDesignation,
  callDurationSeconds,
  callStatus,
  localStream,
  remoteStream,
  screenStream,
  remoteScreenStream,
  remotePresenterName,
  localVideoRef,
  remoteVideoRef,
  remoteAudioRef,
  participants = [],
  isMuted,
  isVideoOff,
  remoteIsVideoOff = false,
  isOnHold = false,
  remoteIsOnHold = false,
  remoteHoldByName,
  isScreenSharing,
  remoteIsScreenSharing = false,
  isReconnecting,
  peerReconnecting,
  isRecording = false,
  recordingSeconds = 0,
  onToggleRecording,
  contacts = [],
  onInviteColleague,
  roomMessages = [],
  onSendRoomMessage,
  onRoomTyping,
  isPeerTypingInRoom = false,
  onToggleMute,
  onToggleHold,
  onToggleVideo,
  onToggleScreenShare,
  onToggleFullscreen,
  onMinimize,
  onTogglePiP,
  onEndCall,
  onAddParticipant,
  onOpenSettings,
  onSwitchCamera,
}: DreamsVideoCallScreenProps) {
  const [selectedHeroUserId, setSelectedHeroUserId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSearch, setInviteSearch] = useState("");
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [roomInput, setRoomInput] = useState("");
  const [isSendingRoomMsg, setIsSendingRoomMsg] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const presentationVideoRef = useRef<HTMLVideoElement | null>(null);
  const roomEndRef = useRef<HTMLDivElement | null>(null);
  const inviteBoxRef = useRef<HTMLDivElement | null>(null);

  // Close inline invite popover on outside click
  useEffect(() => {
    if (!inviteOpen) return;
    const onDown = (e: MouseEvent) => {
      if (inviteBoxRef.current && !inviteBoxRef.current.contains(e.target as Node)) {
        setInviteOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [inviteOpen]);

  useEffect(() => {
    roomEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [roomMessages.length, isPeerTypingInRoom]);

  // Assemble full participants list
  const fullList: GridParticipant[] =
    participants.length > 0
      ? participants
      : [
          {
            userId: currentUserId || "local-user",
            name: currentUserName || "You",
            avatarUrl: currentUserAvatar || null,
            stream: localStream,
            isLocal: true,
            isCameraOff: isVideoOff,
            isMuted,
          },
          {
            userId: "remote-user",
            name: targetName || "Colleague",
            avatarUrl: targetAvatar || null,
            stream: remoteStream,
            isLocal: false,
            isCameraOff: remoteIsVideoOff,
            isMuted: false,
          },
        ];

  const uniqueRemoteStreams: MediaStream[] = [];
  if (remoteStream) uniqueRemoteStreams.push(remoteStream);
  for (const p of fullList) {
    if (!p.isLocal && p.stream && !uniqueRemoteStreams.includes(p.stream)) {
      uniqueRemoteStreams.push(p.stream);
    }
  }

  const defaultHero = fullList.find((p) => !p.isLocal) || fullList[0];
  const currentHero = selectedHeroUserId
    ? fullList.find((p) => p.userId === selectedHeroUserId) || defaultHero
    : defaultHero;

  const isHeroLocal = !!currentHero?.isLocal;
  const heroName = currentHero
    ? isHeroLocal
      ? currentUserName || "You"
      : currentHero.name
    : targetName || "Colleague";
  const heroAvatar = currentHero?.avatarUrl || (isHeroLocal ? currentUserAvatar : targetAvatar);

  const activeHeroStream = isHeroLocal ? localStream : currentHero?.stream || remoteStream;
  const hasLiveVideoTrack =
    !!activeHeroStream &&
    activeHeroStream.getVideoTracks().some((t) => t.enabled && t.readyState === "live");
  const isHeroVideoActive = isHeroLocal
    ? !isVideoOff && hasLiveVideoTrack
    : !remoteIsVideoOff && !currentHero?.isCameraOff && hasLiveVideoTrack;

  const hasLocalVideo =
    !isVideoOff &&
    !!localStream &&
    localStream.getVideoTracks().some((t) => t.enabled && t.readyState === "live");

  const isPresentationActive = isScreenSharing || remoteIsScreenSharing;
  const activePresentationStream = isScreenSharing
    ? screenStream || localStream
    : remoteScreenStream || remoteStream;

  useEffect(() => {
    const videoEl = heroVideoRef.current;
    if (!videoEl || isPresentationActive) return;
    if (activeHeroStream) {
      if (videoEl.srcObject !== activeHeroStream) {
        videoEl.srcObject = activeHeroStream;
      }
      videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [activeHeroStream, isHeroLocal, isHeroVideoActive, isPresentationActive]);

  useEffect(() => {
    const pipEl = selfPipVideoRef.current;
    if (!pipEl || isHeroLocal || !hasLocalVideo || !localStream) return;
    if (pipEl.srcObject !== localStream) {
      pipEl.srcObject = localStream;
    }
    pipEl.play().catch(() => {});
  }, [localStream, hasLocalVideo, isHeroLocal]);

  useEffect(() => {
    const presEl = presentationVideoRef.current;
    if (!presEl || !isPresentationActive) return;
    if (activePresentationStream) {
      if (presEl.srcObject !== activePresentationStream) {
        presEl.srcObject = activePresentationStream;
      }
      presEl.play().catch(() => {});
    }
  }, [isPresentationActive, activePresentationStream]);

  // Filter invite candidates not yet in the active call
  const inviteCandidates = useMemo(() => {
    const existingIds = new Set(fullList.map((p) => String(p.userId)));
    if (currentUserId) existingIds.add(String(currentUserId));
    const q = inviteSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      const uid = String(c.userId || "").trim();
      if (!uid || existingIds.has(uid)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.designation && c.designation.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
      );
    });
  }, [contacts, fullList, currentUserId, inviteSearch]);

  const handleInlineInvite = async (userId: string) => {
    if (!onInviteColleague) {
      onAddParticipant();
      setInviteOpen(false);
      return;
    }
    if (invitingId) return;
    setInvitingId(userId);
    try {
      const ok = await onInviteColleague(userId);
      if (ok) {
        setInvitedIds((prev) => new Set([...prev, userId]));
      }
    } finally {
      setInvitingId(null);
    }
  };

  const handleSendRoom = async () => {
    const trimmed = roomInput.trim();
    if (!trimmed || !onSendRoomMessage || isSendingRoomMsg) return;
    setIsSendingRoomMsg(true);
    try {
      await onSendRoomMessage(trimmed);
      setRoomInput("");
      onRoomTyping?.(false);
    } finally {
      setIsSendingRoomMsg(false);
    }
  };

  return (
    <div
      data-testid="dreams-video-call-screen"
      className="w-full h-full grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 font-sans select-none text-foreground bg-card min-h-0"
    >
      {/* Always-mounted unmuted audio outputs for every remote participant */}
      {uniqueRemoteStreams.map((stream, idx) => (
        <RemoteStreamAudio
          key={stream.id || idx}
          stream={stream}
          audioRef={idx === 0 ? remoteAudioRef : undefined}
        />
      ))}

      {/* LEFT COLUMN: CALL HEADER + HERO VIDEO STAGE */}
      <div className="flex flex-col min-w-0 min-h-0 gap-3.5">
        {/* Top Bar matching reference (Back square, Title/Recording Subtitle, Coral Red Leave square) */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="call-btn-minimize"
              onClick={onMinimize}
              className="size-10 rounded-xl bg-muted/60 hover:bg-muted text-foreground inline-flex items-center justify-center border border-border/50 transition-colors cursor-pointer shrink-0"
              title="Back to chat (minimize call)"
              aria-label="Minimize call"
            >
              <ArrowLeft className="size-4" />
            </button>
            <div className="min-w-0 text-left">
              <h1 className="text-sm sm:text-base font-bold text-foreground leading-tight truncate mb-0">
                Video Call
              </h1>
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate mb-0">
                {isRecording
                  ? `Video Recording in progress with ${targetName || "Colleague"}...`
                  : isOnHold
                  ? "Call on hold — Click Resume in options"
                  : remoteIsOnHold
                  ? `${remoteHoldByName || targetName || "Colleague"} put call on hold`
                  : callStatus === "connected"
                  ? `Connected with ${targetName || "Colleague"}`
                  : callStatus === "ringing"
                  ? `Ringing ${targetName || "Colleague"}...`
                  : `Calling ${targetName || "Colleague"}...`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {fullList.length > 2 && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                {fullList.length} in call
              </span>
            )}
            <button
              type="button"
              data-testid="call-btn-leave-top"
              onClick={onEndCall}
              className="size-10 rounded-xl bg-[#FF5A5F] hover:bg-[#f0474d] text-white inline-flex items-center justify-center shadow-sm transition-transform active:scale-95 cursor-pointer shrink-0"
              title="Leave Video Call"
              aria-label="Leave Video Call"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>

        {/* Main Video Stage Container */}
        <div
          data-testid={isPresentationActive ? "screen-share-presentation-stage" : "hero-video-stage"}
          className="relative rounded-2xl overflow-hidden bg-slate-900 flex-1 min-h-[260px] sm:min-h-[380px] flex items-center justify-center shadow-inner border border-border/30"
        >
          {isPresentationActive ? (
            <video
              id="call-presentation-canvas"
              ref={(el) => {
                presentationVideoRef.current = el;
                if (el && activePresentationStream && el.srcObject !== activePresentationStream) {
                  el.srcObject = activePresentationStream;
                  el.play().catch(() => {});
                }
              }}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          ) : (
            <>
              <video
                id="video-call-hero-video"
                ref={(el) => {
                  heroVideoRef.current = el;
                  if (!isHeroLocal && remoteVideoRef) {
                    (remoteVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                  }
                  if (isHeroLocal && localVideoRef) {
                    (localVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                  }
                  if (el && activeHeroStream && el.srcObject !== activeHeroStream) {
                    el.srcObject = activeHeroStream;
                    el.play().catch(() => {});
                  }
                }}
                autoPlay
                playsInline
                muted
                className={cn(
                  "w-full h-full object-cover absolute inset-0 z-0",
                  !isHeroVideoActive && "opacity-0 pointer-events-none"
                )}
              />

              {!isHeroVideoActive && (
                <div className="flex flex-col items-center justify-center gap-3 z-10 p-4">
                  <div
                    id="video-call-hero-avatar"
                    className="size-24 sm:size-28 rounded-full bg-gradient-to-br from-slate-700 to-slate-800 flex items-center justify-center text-white shadow-xl overflow-hidden border-2 border-white/20"
                  >
                    {heroAvatar ? (
                      <img
                        src={heroAvatar}
                        alt={heroName}
                        className="size-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <User className="size-12 text-white/90" />
                    )}
                  </div>
                  <div className="text-center">
                    <p className="text-white text-sm font-semibold mb-0.5">{heroName}</p>
                    <p className="text-xs text-slate-400 mb-0 flex items-center justify-center gap-1.5">
                      <VideoOff className="size-3.5 text-rose-400" />
                      <span>Camera is turned off</span>
                    </p>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Top-Left Translucent Caller Badge (Avatar + Name) */}
          <div className="absolute top-3.5 left-3.5 flex items-center gap-2 z-20">
            <div className="bg-slate-900/55 backdrop-blur-md text-white text-xs font-medium pl-1.5 pr-3 py-1 rounded-full border border-white/15 flex items-center gap-2 shadow-sm">
              <div className="size-6 rounded-full overflow-hidden bg-slate-700 flex items-center justify-center shrink-0">
                {heroAvatar ? (
                  <img src={heroAvatar} alt={heroName} className="size-full object-cover" />
                ) : (
                  <span className="text-[10px] font-bold">
                    {getDeterministicInitials(heroName)}
                  </span>
                )}
              </div>
              <span className="truncate max-w-[150px]">{heroName}</span>
            </div>

            {isPresentationActive && isScreenSharing && (
              <button
                type="button"
                data-testid="btn-stop-presentation"
                onClick={onToggleScreenShare}
                className="bg-rose-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-md hover:bg-rose-500 cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <StopCircle className="size-3.5" />
                <span>Stop Sharing</span>
              </button>
            )}
          </div>

          {/* Top-Right Recording / Timer Pill & Options Menu */}
          <div className="absolute top-3.5 right-3.5 flex items-center gap-2 z-20">
            <button
              type="button"
              data-testid="call-btn-recording-badge"
              onClick={onToggleRecording}
              className="bg-slate-900/55 hover:bg-slate-900/75 backdrop-blur-md text-white text-xs font-semibold px-3 py-1.5 rounded-full border border-white/15 flex items-center gap-2 font-mono shadow-sm transition-colors cursor-pointer"
              title={onToggleRecording ? (isRecording ? "Stop Recording" : "Start Call Recording") : "Call Duration"}
            >
              <span
                className={cn(
                  "size-2.5 rounded-full bg-[#FF5A5F]",
                  (isRecording || callStatus === "connected") && "animate-pulse"
                )}
              />
              <span>
                {formatDuration(isRecording ? recordingSeconds : callDurationSeconds)}
              </span>
            </button>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-testid="call-btn-more-options"
                  className="size-8 rounded-full bg-slate-900/55 hover:bg-slate-900/75 backdrop-blur-md text-white inline-flex items-center justify-center border border-white/15 shadow-sm transition-colors cursor-pointer"
                  title="Call options"
                  aria-label="Call options"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-48 p-1.5 text-xs font-sans rounded-xl">
                {onToggleRecording && (
                  <button
                    type="button"
                    onClick={onToggleRecording}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                  >
                    <Disc className={cn("size-3.5", isRecording ? "text-rose-500 animate-pulse" : "text-muted-foreground")} />
                    <span>{isRecording ? "Stop Recording" : "Record Call"}</span>
                  </button>
                )}
                {onToggleHold && (
                  <button
                    type="button"
                    data-testid="call-btn-hold"
                    onClick={onToggleHold}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                  >
                    {isOnHold ? <Play className="size-3.5 text-amber-500" /> : <Pause className="size-3.5 text-muted-foreground" />}
                    <span>{isOnHold ? "Resume Call" : "Hold Call"}</span>
                  </button>
                )}
                {onTogglePiP && (
                  <button
                    type="button"
                    data-testid="call-btn-pip"
                    onClick={onTogglePiP}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                  >
                    <PictureInPicture2 className="size-3.5 text-muted-foreground" />
                    <span>Picture-in-Picture</span>
                  </button>
                )}
                {onSwitchCamera && (
                  <button
                    type="button"
                    onClick={onSwitchCamera}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                  >
                    <RefreshCw className="size-3.5 text-muted-foreground" />
                    <span>Switch Camera</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                >
                  <Settings className="size-3.5 text-muted-foreground" />
                  <span>Audio & Video Settings</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-left cursor-pointer"
                >
                  <Maximize2 className="size-3.5 text-muted-foreground" />
                  <span>Toggle Fullscreen</span>
                </button>
              </PopoverContent>
            </Popover>
          </div>

          {/* Status Banners */}
          {(isOnHold || remoteIsOnHold) && (
            <div
              data-testid="call-hold-banner"
              className="absolute top-14 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold shadow-lg flex items-center gap-2 z-30 whitespace-nowrap"
            >
              <Pause className="size-3.5 shrink-0" />
              <span>
                {remoteIsOnHold
                  ? `${remoteHoldByName || targetName || "Colleague"} put this call on hold`
                  : "Call on hold"}
              </span>
            </div>
          )}

          {isReconnecting && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold shadow-lg flex items-center gap-2 z-30 animate-pulse">
              <RefreshCw className="size-3.5 animate-spin" />
              <span>Reconnecting WebRTC media stream...</span>
            </div>
          )}

          {peerReconnecting && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold shadow-lg flex items-center gap-2 z-30 animate-pulse">
              <RefreshCw className="size-3.5 animate-spin" />
              <span>
                {targetName} reconnecting ({peerReconnecting.graceSecondsRemaining}s)
              </span>
            </div>
          )}

          {/* Small Local Self-View PIP Corner (click to focus self) */}
          {!isHeroLocal && hasLocalVideo && !isPresentationActive && (
            <button
              type="button"
              onClick={() => setSelectedHeroUserId(fullList.find((p) => p.isLocal)?.userId || null)}
              className="absolute bottom-20 right-3.5 w-28 sm:w-36 aspect-video rounded-xl overflow-hidden border-2 border-white/40 shadow-xl bg-slate-800 z-20 cursor-pointer hover:scale-[1.02] transition-transform"
              title="Click to focus your video"
            >
              <video
                ref={(el) => {
                  selfPipVideoRef.current = el;
                  if (localVideoRef) {
                    (localVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                  }
                  if (el && localStream && el.srcObject !== localStream) {
                    el.srcObject = localStream;
                    el.play().catch(() => {});
                  }
                }}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </button>
          )}

          {/* Bottom-Center Dark Translucent 5-Button Dock (Image 6 & 7) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 bg-slate-900/45 backdrop-blur-md rounded-full px-3 py-2 flex items-center gap-2.5 sm:gap-3 shadow-2xl border border-white/15">
            <button
              type="button"
              data-testid="call-btn-mute"
              onClick={onToggleMute}
              className={cn(
                "size-10 rounded-full inline-flex items-center justify-center cursor-pointer transition-all shadow-sm",
                isMuted
                  ? "bg-rose-500 text-white"
                  : "bg-white text-slate-900 hover:bg-slate-100"
              )}
              title={isMuted ? "Unmute Mic" : "Mute Mic"}
              aria-label="Mute"
            >
              {isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>

            <button
              type="button"
              data-testid="call-btn-video"
              onClick={onToggleVideo}
              className={cn(
                "size-10 rounded-full inline-flex items-center justify-center cursor-pointer transition-all shadow-sm",
                isVideoOff
                  ? "bg-rose-500 text-white"
                  : "bg-white text-slate-900 hover:bg-slate-100"
              )}
              title={isVideoOff ? "Turn Camera On" : "Turn Camera Off"}
              aria-label="Video"
            >
              {isVideoOff ? <VideoOff className="size-4" /> : <Video className="size-4" />}
            </button>

            <button
              type="button"
              data-testid="call-btn-hangup"
              onClick={onEndCall}
              className="size-10 rounded-full bg-[#FF5A5F] hover:bg-[#f0474d] text-white inline-flex items-center justify-center cursor-pointer shadow-md transition-transform hover:scale-105 active:scale-95"
              title="End Call"
              aria-label="End call"
            >
              <PhoneOff className="size-4" />
            </button>

            <button
              type="button"
              data-testid="call-btn-settings"
              onClick={onOpenSettings}
              className="size-10 rounded-full bg-white hover:bg-slate-100 text-slate-900 inline-flex items-center justify-center cursor-pointer transition-colors shadow-sm"
              title="Speaker & Audio Settings"
              aria-label="Speaker Settings"
            >
              <Volume2 className="size-4" />
            </button>

            <button
              type="button"
              data-testid="call-btn-screenshare"
              onClick={onToggleScreenShare}
              className={cn(
                "size-10 rounded-full inline-flex items-center justify-center cursor-pointer transition-all shadow-sm",
                isScreenSharing
                  ? "bg-primary text-white ring-2 ring-white/60"
                  : "bg-white text-slate-900 hover:bg-slate-100"
              )}
              title={isScreenSharing ? "Stop Screen Share" : "Share Screen"}
              aria-label="Screen share"
            >
              <MonitorUp className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: PARTICIPANTS + INLINE INVITE DROPDOWN + ROOM CHAT */}
      <div className="flex flex-col min-h-0 gap-3 border-t lg:border-t-0 lg:border-l border-border/60 pt-3 lg:pt-0 lg:pl-4 relative">
        {/* Participants Header & Inline Invite Dropdown */}
        <div className="relative shrink-0" ref={inviteBoxRef}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="text-left">
              <h2 className="text-sm font-bold text-foreground mb-0">Participants</h2>
              <p className="text-[11px] text-muted-foreground mb-0">
                Total Members {String(fullList.length).padStart(2, "0")}
              </p>
            </div>
            <button
              type="button"
              data-testid="call-btn-add-participant"
              onClick={() => {
                if (contacts.length > 0 && onInviteColleague) {
                  setInviteOpen((prev) => !prev);
                } else {
                  onAddParticipant();
                }
              }}
              className={cn(
                "size-9 rounded-xl inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0",
                inviteOpen
                  ? "bg-foreground text-background border-foreground"
                  : "bg-muted/60 hover:bg-muted text-foreground border-border/50"
              )}
              title="Add Colleague to Call"
              aria-label="Add Participant"
            >
              <Plus className="size-4" />
            </button>
          </div>

          {/* Inline Search & Invite Dropdown Card (Image 6) */}
          {inviteOpen && (
            <div
              data-testid="call-inline-invite-dropdown"
              className="absolute right-0 top-11 z-50 w-full rounded-2xl bg-card border border-border/80 shadow-2xl overflow-hidden"
            >
              <div className="p-2.5 border-b border-border/60">
                <div className="relative">
                  <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={inviteSearch}
                    onChange={(e) => setInviteSearch(e.target.value)}
                    placeholder="Search"
                    className="w-full h-8 rounded-lg bg-muted/50 border border-border/50 pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-border/40">
                {inviteCandidates.length === 0 ? (
                  <div className="py-5 text-center text-xs text-muted-foreground">
                    No matching colleagues
                  </div>
                ) : (
                  inviteCandidates.slice(0, 20).map((colleague) => {
                    const isInviting = invitingId === colleague.userId;
                    const isInvited = invitedIds.has(colleague.userId);
                    const initials = getDeterministicInitials(colleague.name);
                    const badgeColor = getDeterministicAvatarColor(colleague.name);

                    return (
                      <button
                        key={colleague.userId}
                        type="button"
                        disabled={isInviting || isInvited}
                        onClick={() => void handleInlineInvite(colleague.userId)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-muted/50 transition-colors text-left cursor-pointer disabled:opacity-60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {colleague.avatarUrl ? (
                            <img
                              src={colleague.avatarUrl}
                              alt={colleague.name}
                              className="size-8 rounded-full object-cover shrink-0 border border-border/60"
                            />
                          ) : (
                            <div
                              className={cn(
                                "size-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border",
                                badgeColor
                              )}
                            >
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate mb-0">
                              {colleague.name}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate mb-0">
                              {colleague.designation || colleague.email || "Team Member"}
                            </p>
                          </div>
                        </div>
                        {isInviting ? (
                          <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                        ) : isInvited ? (
                          <Check className="size-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <UserPlus className="size-3.5 text-muted-foreground shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Participant Cards */}
          <div className="space-y-2 max-h-40 overflow-y-auto pr-0.5">
            {fullList.map((p, idx) => {
              const displayName = p.isLocal ? `${p.name}${p.name === "You" ? "" : " (You)"}` : p.name;
              const designation = p.isLocal
                ? currentUserDesignation || "Host / Participant"
                : targetDesignation || "Team Member";
              const initials = getDeterministicInitials(p.name);
              const badgeColor = getDeterministicAvatarColor(p.name);

              return (
                <div
                  key={p.userId || idx}
                  data-testid={`filmstrip-tile-${p.userId || idx}`}
                  onClick={() => setSelectedHeroUserId(p.userId)}
                  className={cn(
                    "rounded-xl border px-3 py-2 flex items-center justify-between gap-2.5 bg-card transition-colors cursor-pointer",
                    currentHero?.userId === p.userId
                      ? "border-primary/40 bg-primary/5"
                      : "border-border/70 hover:bg-muted/40"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      {p.avatarUrl ? (
                        <img
                          src={p.avatarUrl}
                          alt={displayName}
                          className="size-8.5 rounded-full object-cover border border-border/60"
                        />
                      ) : (
                        <div
                          className={cn(
                            "size-8.5 rounded-full flex items-center justify-center text-[11px] font-bold border",
                            badgeColor
                          )}
                        >
                          {initials}
                        </div>
                      )}
                      <span
                        className={cn(
                          "size-2.5 rounded-full absolute -bottom-0.5 -right-0.5 border-2 border-card",
                          p.isSpeaking ? "bg-emerald-500 animate-pulse" : "bg-emerald-500"
                        )}
                      />
                    </div>
                    <div className="min-w-0 text-left">
                      <p className="text-xs font-semibold text-foreground truncate mb-0">
                        {displayName}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate mb-0">
                        {designation}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {p.isMuted && <MicOff className="size-3 text-rose-500" />}
                    {p.isSpeaking && <AudioLines className="size-3.5 text-emerald-500 animate-pulse" />}
                    <MoreHorizontal className="size-3.5 text-muted-foreground" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Room Chat Section (Image 7) */}
        <div className="flex-1 flex flex-col min-h-0 pt-1">
          <div className="flex items-center justify-between mb-2 shrink-0">
            <h3 className="text-xs font-semibold text-foreground mb-0">Room Chat</h3>
          </div>

          <div
            data-testid="call-room-chat-feed"
            className="flex-1 overflow-y-auto space-y-2.5 pr-1 text-left"
          >
            {roomMessages.filter((m) => Boolean(m.content && m.content.trim())).length === 0 ? (
              <div className="py-6 text-center text-[11px] text-muted-foreground">
                No in-call messages yet. Say hello below.
              </div>
            ) : (
              roomMessages
                .filter((m) => Boolean(m.content && m.content.trim()))
                .slice(-20)
                .map((msg) => (
                <div key={msg.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {!msg.isLocal && (
                        <div className="relative shrink-0">
                          {msg.senderAvatar ? (
                            <img
                              src={msg.senderAvatar}
                              alt={msg.senderName}
                              className="size-6 rounded-full object-cover border border-border/60"
                            />
                          ) : (
                            <div
                              className={cn(
                                "size-6 rounded-full flex items-center justify-center text-[9px] font-bold border",
                                getDeterministicAvatarColor(msg.senderName)
                              )}
                            >
                              {getDeterministicInitials(msg.senderName)}
                            </div>
                          )}
                          <span className="size-2 rounded-full bg-emerald-500 border border-card absolute -bottom-0.5 -right-0.5" />
                        </div>
                      )}
                      {!msg.isLocal && (
                        <span className="text-[11px] font-semibold text-foreground truncate">
                          {msg.senderName}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-auto">
                      {msg.time}
                    </span>
                  </div>
                  <div
                    className={cn(
                      "rounded-xl px-3 py-2 text-xs leading-relaxed border",
                      msg.isLocal
                        ? "bg-muted/50 text-foreground border-border/50 ml-3"
                        : "bg-card text-foreground border-border/80 shadow-2xs ml-7"
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {isPeerTypingInRoom && (
              <div className="flex items-center gap-2 pt-1">
                <div className="relative shrink-0">
                  {targetAvatar ? (
                    <img
                      src={targetAvatar}
                      alt={targetName}
                      className="size-6 rounded-full object-cover border border-border/60"
                    />
                  ) : (
                    <div
                      className={cn(
                        "size-6 rounded-full flex items-center justify-center text-[9px] font-bold border",
                        getDeterministicAvatarColor(targetName)
                      )}
                    >
                      {getDeterministicInitials(targetName)}
                    </div>
                  )}
                  <span className="size-2 rounded-full bg-emerald-500 border border-card absolute -bottom-0.5 -right-0.5" />
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-card border border-border/80 shadow-2xs inline-flex items-center gap-1">
                  <span className="size-1 rounded-full bg-muted-foreground animate-bounce" />
                  <span className="size-1 rounded-full bg-muted-foreground animate-bounce [animation-delay:150ms]" />
                  <span className="size-1 rounded-full bg-muted-foreground animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div ref={roomEndRef} />
          </div>

          {/* Mini Floating Room Chat Composer */}
          {onSendRoomMessage && (
            <div className="mt-2 rounded-xl border border-border/80 bg-card px-3 py-1.5 flex items-center gap-2 shadow-2xs shrink-0">
              <input
                type="text"
                data-testid="call-room-chat-input"
                value={roomInput}
                onChange={(e) => {
                  setRoomInput(e.target.value);
                  onRoomTyping?.(e.target.value.trim().length > 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendRoom();
                  }
                }}
                placeholder="Send Your Message ..."
                className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none min-w-0"
              />
              <button
                type="button"
                data-testid="call-room-chat-send"
                disabled={!roomInput.trim() || isSendingRoomMsg}
                onClick={() => void handleSendRoom()}
                className="size-8 rounded-lg inline-flex items-center justify-center hover:bg-muted/60 disabled:opacity-40 cursor-pointer transition-transform active:scale-95 shrink-0"
                title="Send message"
                aria-label="Send message"
              >
                <Send className="size-4 fill-amber-400 text-amber-500" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
