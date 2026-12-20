import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getAuthHeaders } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { requestPermission } from '@/services/permissions';
import {
  registerVoiceRecordingStopHandler,
  useDynamicIslandStore,
} from '@/store/dynamic-island-store';
import { Radius } from '@/theme/tokens';
import type { ChatVoiceNote } from '@/types/chat';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

function formatSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

// ── 1. Native + Web Speech-to-Text Dictation Hook ───────────────────────────

export function useSpeechDictation(onTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [isAvailable, setIsAvailable] = useState(false);
  const modRef = useRef<{
    start: (opts?: Record<string, unknown>) => void;
    stop: () => void;
    requestPermissionsAsync?: () => Promise<{ granted: boolean }>;
  } | null>(null);
  const webRecRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const w = globalThis as unknown as {
        SpeechRecognition?: new () => unknown;
        webkitSpeechRecognition?: new () => unknown;
      };
      setIsAvailable(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
      return;
    }
    // Probe native registry BEFORE requiring 'expo-speech-recognition' so Expo Go
    // never executes requireNativeModule('ExpoSpeechRecognition') and never RedBoxes.
    if (!requireOptionalNativeModule('ExpoSpeechRecognition')) {
      setIsAvailable(false);
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-speech-recognition') as {
        ExpoSpeechRecognitionModule?: {
          start: (opts?: Record<string, unknown>) => void;
          stop: () => void;
          requestPermissionsAsync?: () => Promise<{ granted: boolean }>;
          addListener?: (
            event: string,
            cb: (ev: { results?: Array<{ transcript?: string }> }) => void
          ) => { remove: () => void };
        };
      };
      if (mod?.ExpoSpeechRecognitionModule) {
        modRef.current = mod.ExpoSpeechRecognitionModule;
        setIsAvailable(true);
        const subResult = mod.ExpoSpeechRecognitionModule.addListener?.('result', (ev) => {
          const text = ev?.results?.[0]?.transcript;
          if (text) onTranscript(text);
        });
        const subEnd = mod.ExpoSpeechRecognitionModule.addListener?.('end', () => {
          setIsListening(false);
        });
        return () => {
          subResult?.remove();
          subEnd?.remove();
        };
      }
    } catch {
      setIsAvailable(false);
    }
  }, [onTranscript]);

  const toggle = useCallback(async () => {
    if (isListening) {
      try {
        modRef.current?.stop();
        webRecRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    if (Platform.OS === 'web') {
      const w = globalThis as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onend: () => void;
          onerror: () => void;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onend: () => void;
          onerror: () => void;
          start: () => void;
          stop: () => void;
        };
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) return;
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript;
        if (text) onTranscript(text);
      };
      rec.onend = () => setIsListening(false);
      rec.onerror = () => setIsListening(false);
      webRecRef.current = rec;
      setIsListening(true);
      rec.start();
      return;
    }

    if (!modRef.current) return;
    try {
      const perm = await modRef.current.requestPermissionsAsync?.();
      if (perm && !perm.granted) return;
      setIsListening(true);
      modRef.current.start({ lang: 'en-US', interimResults: false });
    } catch {
      setIsListening(false);
    }
  }, [isListening, onTranscript]);

  return { isListening, isAvailable, toggle };
}

// ── 2. Voice Recorder Bar (Record -> Stop & Test Preview -> Send) ───────────

interface RecordedClip {
  uri: string;
  blob?: Blob;
  mimeType: string;
  fileName: string;
  duration: number;
  waveform: number[];
}

export function VoiceRecorderBar({
  threadId,
  onCancel,
  onSendVoiceNote,
}: {
  threadId: string;
  onCancel: () => void;
  onSendVoiceNote: (voiceNote: ChatVoiceNote) => void;
}) {
  const theme = useAppTheme();
  const [phase, setPhase] = useState<'recording' | 'preview'>('recording');
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [clip, setClip] = useState<RecordedClip | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 24 }, () => 0.22));
  const [err, setErr] = useState<string | null>(null);

  // Native recorder ref
  const nativeRecRef = useRef<{
    stop?: () => Promise<void>;
    pause?: () => void;
    record?: () => void;
    uri?: string | null;
    getStatus?: () => { metering?: number; durationMillis?: number; url?: string | null; isRecording?: boolean };
  } | null>(null);

  // Web MediaRecorder refs
  const webRecorderRef = useRef<MediaRecorder | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const webChunksRef = useRef<Blob[]>([]);
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAnalyserRef = useRef<AnalyserNode | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const nativePreviewRef = useRef<{ play?: () => void; pause?: () => void; remove?: () => void } | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTsRef = useRef<number>(Date.now());
  const elapsedRef = useRef(0);
  const barsRef = useRef(bars);
  barsRef.current = bars;

  const stopTimersAndStreams = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (waveTimerRef.current) {
      clearInterval(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((t) => t.stop());
      webStreamRef.current = null;
    }
    if (webAudioCtxRef.current) {
      void webAudioCtxRef.current.close().catch(() => {});
      webAudioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const startRecording = async () => {
      if (Platform.OS === 'web') {
        try {
          if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            throw new Error('Microphone recording is not supported in this browser.');
          }
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!mounted) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          webStreamRef.current = stream;
          webChunksRef.current = [];

          const mime =
            typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? 'audio/webm;codecs=opus'
              : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
                ? 'audio/webm'
                : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
                  ? 'audio/mp4'
                  : '';

          const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
          mr.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) webChunksRef.current.push(ev.data);
          };
          mr.start(150);
          webRecorderRef.current = mr;
          const startedAt = Date.now();
          startTsRef.current = startedAt;
          useDynamicIslandStore.getState().setVoiceRecording({
            active: true,
            paused: false,
            startedAtMs: startedAt,
            label: 'Voice Note',
          });

          // Live Web Audio AnalyserNode waveform
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const src = ctx.createMediaStreamSource(stream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 64;
              src.connect(analyser);
              webAudioCtxRef.current = ctx;
              webAnalyserRef.current = analyser;
            }
          } catch {
            // fallback random metering
          }

          startTsRef.current = Date.now();
          timerRef.current = setInterval(() => {
            if (!mounted) return;
            elapsedRef.current += 1;
            setElapsed(elapsedRef.current);
          }, 1000);
          waveTimerRef.current = setInterval(() => {
            if (!mounted) return;
            let level = 0.28 + Math.random() * 0.4;
            if (webAnalyserRef.current) {
              const arr = new Uint8Array(webAnalyserRef.current.frequencyBinCount);
              webAnalyserRef.current.getByteFrequencyData(arr);
              const avg = arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
              level = Math.max(0.16, Math.min(1, avg / 110));
            }
            setBars((prev) => {
              const next = [...prev.slice(1), level];
              useDynamicIslandStore.getState().setVoiceRecording({ bars: next });
              return next;
            });
          }, 140);
        } catch (e) {
          if (mounted) {
            setErr(e instanceof Error ? e.message : 'Unable to access microphone.');
          }
        }
        return;
      }

      // Native iOS / Android via expo-audio
      const perm = await requestPermission('microphone');
      if (perm.status !== 'granted') {
        if (mounted) setErr('Microphone permission is required for voice notes.');
        return;
      }
      try {
        if (!requireOptionalNativeModule('ExpoAudio')) {
          if (mounted) setErr('Audio recording requires Expo Audio native support.');
          return;
        }
        const ExpoAudio = await import('expo-audio');
        await ExpoAudio.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        const highPreset = ExpoAudio.RecordingPresets.HIGH_QUALITY;
        // AudioModule.AudioRecorder expects platform-flattened options (not raw nested { ios, android })
        const platformOptions = {
          extension: highPreset.extension,
          sampleRate: highPreset.sampleRate,
          numberOfChannels: Platform.OS === 'ios' ? 1 : highPreset.numberOfChannels,
          bitRate: highPreset.bitRate,
          isMeteringEnabled: true,
          ...(Platform.OS === 'ios' ? highPreset.ios : highPreset.android),
        };
        const rec = new ExpoAudio.AudioModule.AudioRecorder(platformOptions as never);
        await rec.prepareToRecordAsync({
          ...highPreset,
          numberOfChannels: Platform.OS === 'ios' ? 1 : highPreset.numberOfChannels,
          isMeteringEnabled: true,
        });
        if (!mounted) {
          try {
            await rec.stop();
          } catch {
            // ignore
          }
          return;
        }
        rec.record();
        nativeRecRef.current = rec as unknown as typeof nativeRecRef.current;
        const nativeStart = Date.now();
        startTsRef.current = nativeStart;
        useDynamicIslandStore.getState().setVoiceRecording({
          active: true,
          paused: false,
          startedAtMs: nativeStart,
          label: 'Voice Note',
        });
        timerRef.current = setInterval(() => {
          if (!mounted) return;
          elapsedRef.current += 1;
          setElapsed(elapsedRef.current);
        }, 1000);
        waveTimerRef.current = setInterval(() => {
          if (!mounted) return;
          const status = nativeRecRef.current?.getStatus?.();
          const db = typeof status?.metering === 'number' && Number.isFinite(status.metering)
            ? status.metering
            : -32 + Math.random() * 24;
          const norm = Math.max(0.15, Math.min(1, (db + 60) / 55));
          setBars((prev) => {
            const next = [...prev.slice(1), norm];
            useDynamicIslandStore.getState().setVoiceRecording({ bars: next });
            return next;
          });
        }, 160);
      } catch (e) {
        if (mounted) {
          setErr(e instanceof Error ? e.message : 'Audio recording unavailable on this runtime.');
        }
      }
    };

    void startRecording();

    return () => {
      mounted = false;
      registerVoiceRecordingStopHandler(null);
      useDynamicIslandStore.getState().setVoiceRecording({ active: false, paused: false });
      stopTimersAndStreams();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      nativePreviewRef.current?.remove?.();
      try {
        if (webRecorderRef.current && webRecorderRef.current.state !== 'inactive') {
          webRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      try {
        void nativeRecRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
  }, [stopTimersAndStreams]);

  const finalizeRecording = async (): Promise<RecordedClip> => {
    const duration = Math.max(1, elapsedRef.current || Math.round((Date.now() - startTsRef.current) / 1000));
    const snapshotWave = [...barsRef.current];

    if (Platform.OS === 'web') {
      const mr = webRecorderRef.current;
      if (!mr) throw new Error('No active web recording.');
      const blob = await new Promise<Blob>((resolve) => {
        const finish = () => {
          const type = mr.mimeType || 'audio/webm';
          resolve(new Blob(webChunksRef.current, { type }));
        };
        if (mr.state === 'inactive') {
          finish();
          return;
        }
        mr.onstop = finish;
        mr.stop();
      });
      stopTimersAndStreams();
      const isMp4 = blob.type.includes('mp4');
      const ext = isMp4 ? 'm4a' : 'webm';
      const uri = URL.createObjectURL(blob);
      return {
        uri,
        blob,
        mimeType: isMp4 ? 'audio/mp4' : 'audio/webm',
        fileName: `voice-note-${Date.now()}.${ext}`,
        duration,
        waveform: snapshotWave,
      };
    }

    stopTimersAndStreams();
    const rec = nativeRecRef.current;
    nativeRecRef.current = null;
    if (!rec) throw new Error('No active recording found.');
    await rec.stop?.();
    const statusUrl = rec.getStatus?.()?.url;
    const rawUri = (rec.uri || statusUrl || '').trim();
    if (!rawUri) throw new Error('Recording produced no audio file.');
    const normalizedUri = rawUri.startsWith('/') ? `file://${rawUri}` : rawUri;

    // Reset iOS audio session back to playback mode so Test preview plays via loudspeaker
    try {
      const ExpoAudio = await import('expo-audio');
      await ExpoAudio.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
    } catch {
      // ignore session reset warning
    }

    const extMatch = normalizedUri.match(/\.([a-z0-9]+)(?:\?|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'm4a';
    const mimeType =
      ext === '3gp' ? 'audio/3gpp' : ext === 'aac' ? 'audio/aac' : ext === 'wav' ? 'audio/wav' : 'audio/mp4';

    return {
      uri: normalizedUri,
      mimeType,
      fileName: `voice-note-${Date.now()}.${ext}`,
      duration,
      waveform: snapshotWave,
    };
  };

  const handleTogglePause = () => {
    void impactLight();
    if (Platform.OS === 'web') {
      const mr = webRecorderRef.current;
      if (!mr) return;
      if (paused && mr.state === 'paused') {
        mr.resume();
        setPaused(false);
        useDynamicIslandStore.getState().setVoiceRecording({ paused: false });
      } else if (!paused && mr.state === 'recording') {
        mr.pause();
        setPaused(true);
        useDynamicIslandStore.getState().setVoiceRecording({ paused: true });
      }
      return;
    }
    if (!nativeRecRef.current) return;
    if (paused) {
      nativeRecRef.current.record?.();
      setPaused(false);
      useDynamicIslandStore.getState().setVoiceRecording({ paused: false });
    } else {
      nativeRecRef.current.pause?.();
      setPaused(true);
      useDynamicIslandStore.getState().setVoiceRecording({ paused: true });
    }
  };

  // Stop & enter Preview/Test mode so user can listen before sending!
  const handleStopToPreview = async () => {
    void impactLight();
    try {
      const recorded = await finalizeRecording();
      useDynamicIslandStore.getState().setVoiceRecording({ active: false, paused: false });
      setClip(recorded);
      setPhase('preview');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to finalize recording.');
    }
  };

  registerVoiceRecordingStopHandler(() => {
    void handleStopToPreview();
  });

  const handleTogglePreviewPlay = async () => {
    if (!clip) return;
    void impactLight();
    if (Platform.OS === 'web') {
      if (!previewAudioRef.current) {
        const audio = new Audio(clip.uri);
        audio.onended = () => setPreviewPlaying(false);
        previewAudioRef.current = audio;
      }
      if (previewPlaying) {
        previewAudioRef.current.pause();
        setPreviewPlaying(false);
      } else {
        await previewAudioRef.current.play().catch(() => {});
        setPreviewPlaying(true);
      }
      return;
    }

    try {
      if (!nativePreviewRef.current) {
        if (!requireOptionalNativeModule('ExpoAudio')) return;
        const ExpoAudio = await import('expo-audio');
        nativePreviewRef.current = ExpoAudio.createAudioPlayer({ uri: clip.uri }) as unknown as typeof nativePreviewRef.current;
      }
      if (previewPlaying) {
        nativePreviewRef.current?.pause?.();
        setPreviewPlaying(false);
      } else {
        nativePreviewRef.current?.play?.();
        setPreviewPlaying(true);
      }
    } catch {
      setPreviewPlaying(false);
    }
  };

  const handleUploadAndSend = async () => {
    if (uploading) return;
    setErr(null);
    setUploading(true);
    setUploadProgress(5);
    let targetClip: RecordedClip | null = clip;
    try {
      if (!targetClip) {
        targetClip = await finalizeRecording();
        setClip(targetClip);
        setPhase('preview');
      }
      previewAudioRef.current?.pause();
      nativePreviewRef.current?.pause?.();

      const uploaded = await chatApi.uploadAttachments(
        [
          {
            uri: targetClip.uri,
            file: targetClip.blob,
            name: targetClip.fileName,
            type: targetClip.mimeType,
          },
        ],
        threadId,
        { onProgress: (pct) => setUploadProgress(pct) }
      );
      const file = uploaded[0];
      if (!file?.url) throw new Error('Voice upload failed.');
      void notifySuccess();
      onSendVoiceNote({
        id: file.id,
        mediaId: file.mediaId,
        url: file.url,
        signedUrl: file.signedPreviewUrl || file.signedDownloadUrl,
        duration: targetClip.duration,
        size: file.size || targetClip.blob?.size,
        waveform: targetClip.waveform,
      });
    } catch (e) {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Unable to send voice note.');
      setUploading(false);
      setUploadProgress(0);
    }
  };

  if (err && !clip) {
    return (
      <View style={[styles.recBar, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}>
        <AppText variant="micro" color={theme.danger} style={styles.flex}>
          {err}
        </AppText>
        <Pressable onPress={onCancel} accessibilityLabel="Dismiss voice error">
          <AppSymbol name="xmark.circle.fill" size={20} color={theme.textMuted} />
        </Pressable>
      </View>
    );
  }

  if (phase === 'preview' && clip) {
    return (
      <View style={styles.previewStack}>
        {err ? (
          <AppText variant="micro" color={theme.danger}>
            {err}
          </AppText>
        ) : null}
        <View style={[styles.recBar, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.brandPrimary }]}>
          <Pressable onPress={onCancel} disabled={uploading} accessibilityLabel="Discard recorded voice note">
            <AppSymbol name="trash" size={18} color={theme.danger} />
          </Pressable>
          <Pressable
            onPress={() => void handleTogglePreviewPlay()}
            disabled={uploading}
            accessibilityLabel={previewPlaying ? 'Pause voice preview' : 'Play and test voice preview'}
            style={[styles.testBtn, { backgroundColor: theme.bgBrandSoft }]}
          >
            <AppSymbol name={previewPlaying ? 'pause.fill' : 'play.fill'} size={15} color={theme.brandPrimary} />
            <AppText variant="micro" color={theme.brandPrimary}>
              {previewPlaying ? 'Playing' : 'Test'}
            </AppText>
          </Pressable>
          <View style={styles.waveRow}>
            {clip.waveform.map((h, i) => (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    height: Math.max(4, Math.round(h * 20)),
                    backgroundColor: theme.brandPrimary,
                  },
                ]}
              />
            ))}
          </View>
          <AppText variant="micro" color={theme.textPrimary} tabular>
            {uploading ? `${uploadProgress}%` : formatSec(clip.duration)}
          </AppText>
          <Pressable
            onPress={() => void handleUploadAndSend()}
            disabled={uploading}
            accessibilityLabel="Send recorded voice note"
            style={[styles.sendCircle, { backgroundColor: theme.brandPrimary, opacity: uploading ? 0.7 : 1 }]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : (
              <AppSymbol name="paperplane.fill" size={15} color={theme.textOnBrand} />
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.recBar, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}>
      <Pressable onPress={onCancel} accessibilityLabel="Discard recording">
        <AppSymbol name="trash" size={18} color={theme.danger} />
      </Pressable>
      <View style={[styles.recDot, { backgroundColor: paused ? theme.textMuted : theme.danger }]} />
      <View style={styles.waveRow}>
        {bars.map((h, i) => (
          <View
            key={i}
            style={[
              styles.waveBar,
              {
                height: Math.max(4, Math.round(h * 22)),
                backgroundColor: paused ? theme.textMuted : theme.danger,
              },
            ]}
          />
        ))}
      </View>
      <AppText variant="micro" color={theme.textPrimary} tabular>
        {formatSec(elapsed)}
      </AppText>
      <Pressable onPress={handleTogglePause} accessibilityLabel={paused ? 'Resume recording' : 'Pause recording'}>
        <AppSymbol name={paused ? 'play.fill' : 'pause.fill'} size={18} color={theme.textPrimary} />
      </Pressable>
      <Pressable
        onPress={() => void handleStopToPreview()}
        accessibilityLabel="Stop and test voice note"
        style={[styles.stopTestPill, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
      >
        <AppSymbol name="stop.fill" size={12} color={theme.danger} />
        <AppText variant="micro" color={theme.textPrimary}>Test</AppText>
      </Pressable>
      <Pressable
        onPress={() => void handleUploadAndSend()}
        disabled={uploading}
        accessibilityLabel="Send voice note"
        style={[styles.sendCircle, { backgroundColor: theme.brandPrimary, opacity: uploading ? 0.6 : 1 }]}
      >
        <AppSymbol name="paperplane.fill" size={15} color={theme.textOnBrand} />
      </Pressable>
    </View>
  );
}

// ── 3. Inline 28-Bar Seekable VoiceNotePlayer (Web HTMLAudio + Native expo-audio) ──

export function VoiceNotePlayer({
  messageId,
  voiceNote,
  mine,
}: {
  messageId: string;
  voiceNote: ChatVoiceNote;
  mine: boolean;
}) {
  const theme = useAppTheme();
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playError, setPlayError] = useState<string | null>(null);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [progress, setProgress] = useState(0);
  const [transcript, setTranscript] = useState<string | null>(voiceNote.transcript || null);
  const [savingTx, setSavingTx] = useState(false);

  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const webBlobUrlRef = useRef<string | null>(null);
  const cachedLocalUriRef = useRef<string | null>(null);
  const nativePlayerRef = useRef<{
    play?: () => void;
    pause?: () => void;
    seekTo?: (s: number) => void;
    setPlaybackRate?: (r: number) => void;
    remove?: () => void;
    currentTime?: number;
    duration?: number;
    playing?: boolean;
  } | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const audioUrl = voiceNote.signedUrl || voiceNote.url || '';

  const waveform =
    voiceNote.waveform && voiceNote.waveform.length >= 12
      ? voiceNote.waveform.slice(0, 28)
      : [0.3, 0.5, 0.8, 0.4, 0.7, 0.9, 0.5, 0.35, 0.65, 0.85, 0.45, 0.75, 0.6, 0.4, 0.8, 0.95, 0.5, 0.35, 0.7, 0.6, 0.45, 0.8, 0.55, 0.4, 0.65, 0.5, 0.35, 0.3];

  const resetPlayer = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (webAudioRef.current) {
      webAudioRef.current.pause();
      webAudioRef.current = null;
    }
    if (webBlobUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(webBlobUrlRef.current);
      webBlobUrlRef.current = null;
    }
    try {
      nativePlayerRef.current?.remove?.();
    } catch {
      // ignore
    }
    nativePlayerRef.current = null;
    cachedLocalUriRef.current = null;
    setPlaying(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      resetPlayer();
    };
  }, [audioUrl, resetPlayer]);

  const ensureLocalAudioUri = useCallback(async (rawUrl: string): Promise<string> => {
    if (cachedLocalUriRef.current) return cachedLocalUriRef.current;
    if (/^(file|content):\/\//i.test(rawUrl)) {
      cachedLocalUriRef.current = rawUrl;
      return rawUrl;
    }
    const headers = await getAuthHeaders();
    const safeKey = (voiceNote.mediaId || voiceNote.id || messageId || 'vn').replace(/[^a-zA-Z0-9_-]/g, '_');
    // Explicit .m4a extension ensures iOS AVPlayer & Android ExoPlayer always decode the stream cleanly
    const target = new FileSystem.File(FileSystem.Paths.cache, `vn_${safeKey}.m4a`);
    if (target.exists && (target.size ?? 0) > 128) {
      cachedLocalUriRef.current = target.uri;
      return target.uri;
    }
    const downloaded = await FileSystem.File.downloadFileAsync(rawUrl, target, {
      headers,
      idempotent: true,
    });
    if (!downloaded.exists || (downloaded.size ?? 0) <= 64) {
      try {
        downloaded.delete();
      } catch {
        // ignore cleanup error
      }
      throw new Error('Voice note audio could not be downloaded.');
    }
    cachedLocalUriRef.current = downloaded.uri;
    return downloaded.uri;
  }, [messageId, voiceNote.id, voiceNote.mediaId]);

  const togglePlay = async () => {
    void impactLight();
    if (!audioUrl || loadingAudio) return;
    setPlayError(null);

    if (Platform.OS === 'web') {
      try {
        if (!webAudioRef.current) {
          setLoadingAudio(true);
          let playableSrc = audioUrl;
          try {
            const headers = await getAuthHeaders();
            const resp = await fetch(audioUrl, { headers });
            if (resp.ok) {
              const blob = await resp.blob();
              if (blob.size > 0) {
                const objUrl = URL.createObjectURL(blob);
                webBlobUrlRef.current = objUrl;
                playableSrc = objUrl;
              }
            }
          } catch {
            // Fall back to direct signed URL
          } finally {
            setLoadingAudio(false);
          }
          const audio = new Audio(playableSrc);
          audio.ontimeupdate = () => {
            const dur = audio.duration || voiceNote.duration || 1;
            setProgress(Math.min(1, audio.currentTime / Math.max(0.5, dur)));
          };
          audio.onended = () => {
            setPlaying(false);
            setProgress(0);
          };
          audio.onerror = () => {
            setPlaying(false);
            setPlayError('Unable to play voice note');
          };
          webAudioRef.current = audio;
        }
        if (playing) {
          webAudioRef.current.pause();
          setPlaying(false);
        } else {
          webAudioRef.current.playbackRate = speed;
          await webAudioRef.current.play();
          setPlaying(true);
        }
      } catch (err) {
        setPlaying(false);
        setLoadingAudio(false);
        setPlayError(err instanceof Error ? err.message : 'Unable to play voice note');
      }
      return;
    }

    try {
      const ExpoAudio = requireOptionalNativeModule('ExpoAudio') ? await import('expo-audio') : null;
      if (!ExpoAudio) {
        setPlayError('Audio player unavailable');
        return;
      }

      if (playing && nativePlayerRef.current) {
        nativePlayerRef.current.pause?.();
        if (tickRef.current) {
          clearInterval(tickRef.current);
          tickRef.current = null;
        }
        setPlaying(false);
        return;
      }

      // Always configure loudspeaker playback & silent-mode bypass before playing on iOS/Android
      await ExpoAudio.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldRouteThroughEarpiece: false,
        interruptionMode: 'duckOthers',
      }).catch(() => {});

      if (!nativePlayerRef.current) {
        setLoadingAudio(true);
        const localUri = await ensureLocalAudioUri(audioUrl);
        setLoadingAudio(false);
        const p = ExpoAudio.createAudioPlayer({ uri: localUri });
        nativePlayerRef.current = p as unknown as typeof nativePlayerRef.current;
      }

      const curPos = nativePlayerRef.current?.currentTime || 0;
      const totalDur = nativePlayerRef.current?.duration || voiceNote.duration || 0;
      if (totalDur > 0 && curPos >= totalDur - 0.15) {
        nativePlayerRef.current?.seekTo?.(0);
        setProgress(0);
      }
      nativePlayerRef.current?.setPlaybackRate?.(speed);
      nativePlayerRef.current?.play?.();
      setPlaying(true);

      if (tickRef.current) clearInterval(tickRef.current);
      let idleTicks = 0;
      tickRef.current = setInterval(() => {
        const player = nativePlayerRef.current;
        if (!player) return;
        const cur = player.currentTime || 0;
        const dur = player.duration && player.duration > 0 ? player.duration : voiceNote.duration || 1;
        const ratio = Math.min(1, cur / Math.max(0.5, dur));
        setProgress(ratio);
        const finished = ratio >= 0.99 || (cur > 0.15 && player.playing === false && ++idleTicks >= 3);
        if (finished) {
          if (tickRef.current) {
            clearInterval(tickRef.current);
            tickRef.current = null;
          }
          setPlaying(false);
          setProgress(0);
        }
      }, 180);
    } catch (err) {
      setLoadingAudio(false);
      setPlaying(false);
      setPlayError(err instanceof Error ? err.message : 'Unable to play voice note');
      void notifyError();
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (webAudioRef.current) webAudioRef.current.playbackRate = next;
    nativePlayerRef.current?.setPlaybackRate?.(next);
  };

  const seekToBar = (barIndex: number) => {
    const ratio = barIndex / Math.max(1, waveform.length - 1);
    setProgress(ratio);
    if (webAudioRef.current) {
      const dur = webAudioRef.current.duration || voiceNote.duration || 0;
      if (dur > 0) webAudioRef.current.currentTime = ratio * dur;
      return;
    }
    const dur = nativePlayerRef.current?.duration || voiceNote.duration || 0;
    if (dur > 0) nativePlayerRef.current?.seekTo?.(ratio * dur);
  };

  const fg = mine ? theme.textOnBrand : theme.brandPrimary;
  const muted = mine ? 'rgba(255,255,255,0.45)' : theme.border;

  return (
    <View style={styles.playerWrap}>
      <View style={styles.playerRow}>
        <Pressable
          onPress={() => void togglePlay()}
          disabled={loadingAudio}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'}
          style={[
            styles.playBtn,
            { backgroundColor: mine ? 'rgba(255,255,255,0.22)' : theme.bgBrandSoft },
          ]}
        >
          {loadingAudio ? (
            <ActivityIndicator size="small" color={fg} />
          ) : (
            <AppSymbol name={playing ? 'pause.fill' : 'play.fill'} size={15} color={fg} />
          )}
        </Pressable>

        <View style={styles.playerBars}>
          {waveform.map((val, idx) => {
            const active = idx / waveform.length <= progress;
            return (
              <Pressable key={idx} onPress={() => seekToBar(idx)} style={styles.barHit}>
                <View
                  style={[
                    styles.waveBar,
                    {
                      height: Math.max(5, Math.round(val * 22)),
                      backgroundColor: active ? fg : muted,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={cycleSpeed}
          style={[
            styles.speedPill,
            { backgroundColor: mine ? 'rgba(255,255,255,0.18)' : theme.bgSurfaceAlt },
          ]}
        >
          <AppText variant="micro" color={mine ? theme.textOnBrand : theme.textPrimary} tabular>
            {`${speed}x`}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.playerFooter}>
        <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted} tabular>
          {loadingAudio ? 'Loading...' : formatSec(voiceNote.duration || 0)}
        </AppText>
        {!transcript ? (
          <Pressable
            disabled={savingTx}
            onPress={async () => {
              setSavingTx(true);
              try {
                const note = 'Voice message transcription saved';
                await chatApi.saveVoiceTranscript(messageId, note);
                setTranscript(note);
              } catch {
                // ignore
              } finally {
                setSavingTx(false);
              }
            }}
          >
            <AppText variant="micro" color={mine ? theme.textOnBrand : theme.brandPrimary}>
              {savingTx ? 'Saving...' : 'Transcribe'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {playError ? (
        <AppText variant="micro" color={mine ? theme.textOnBrand : theme.danger}>
          {playError}
        </AppText>
      ) : null}

      {transcript ? (
        <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.88)' : theme.textSecondary}>
          {transcript}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  previewStack: { gap: 4 },
  recBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  stopTestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waveRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 24,
  },
  waveBar: {
    width: 2.5,
    borderRadius: 2,
  },
  sendCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerWrap: { minWidth: 220, gap: 4 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerBars: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 26,
  },
  barHit: { paddingVertical: 4, paddingHorizontal: 0.5 },
  speedPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  playerFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
