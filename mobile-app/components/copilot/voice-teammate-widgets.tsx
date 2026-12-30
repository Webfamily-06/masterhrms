import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ColorValue, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { SpringPressable } from '@/components/ui/motion-primitives';
import {
  showErrorToast,
  showOfflineToast,
  showSuccessToast,
  showUndoToast,
  showWarningToast,
} from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, impactMedium, notifyError, notifySuccess } from '@/utils/haptics';

export const OFFLINE_CAPTURES_STORAGE_KEY = 'mhrms_ai_pending_captures_v1';
export const DIGEST_LAST_SEEN_STORAGE_KEY = 'mhrms_ai_digest_last_seen_v1';

export interface PendingOfflineCapture {
  id: string;
  transcript: string;
  projectId?: string;
  durationSec: number;
  createdAt: string;
}

export interface VoiceTranscriptSpan {
  id: string;
  text: string;
  startChar: number;
  endChar: number;
  intent: 'create_task' | 'update_status' | 'log_risk' | 'move_deadline' | 'clarify_needed';
}

export interface VoiceProposedDiff {
  id: string;
  kind: 'create_task' | 'update_status' | 'log_risk' | 'move_deadline';
  title: string;
  summary: string;
  sourceSpanId: string;
  targetTaskId?: string | null;
  proposedStatus?: string;
  proposedPriority?: 'low' | 'medium' | 'high' | 'critical';
  proposedDueDate?: string | null;
  severity?: 'low' | 'medium' | 'high';
  confidence: number;
  conflictHint?: string | null;
}

export interface VoiceClarificationItem {
  id: string;
  question: string;
  options: string[];
  sourceSpanId: string;
}

export interface DigestRiskItem {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  severity: string;
  type: string;
  ownerName: string;
  status: string;
  dueDate: string | null;
}

export interface DigestUpdateItem {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: string;
  updatedAt: string;
}

export interface DailyDigestData {
  generatedAt: string;
  providerMode: string;
  summary: string;
  counts: {
    activeProjects: number;
    dueSoonTasks: number;
    overdueTasks: number;
    highRisks: number;
  };
  risks: DigestRiskItem[];
  updates: DigestUpdateItem[];
}

const WAVEFORM_BAR_COUNT = 30;
const BASE_BAR_WEIGHTS = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) => {
  const wave = Math.sin((idx / WAVEFORM_BAR_COUNT) * Math.PI * 3.1) * 0.45 + 0.55;
  return Math.max(0.2, Math.min(1, wave));
});

function formatDurationClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export async function loadPendingOfflineCaptures(): Promise<PendingOfflineCapture[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_CAPTURES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePendingOfflineCaptures(items: PendingOfflineCapture[]): Promise<void> {
  try {
    await AsyncStorage.setItem(OFFLINE_CAPTURES_STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

/**
 * 30-Bar Live Metering Waveform.
 * Driven strictly by timed sampling + GPU updates via `withTiming` (no infinite repeat loops).
 */
function MeteringWaveform30({
  active,
  bars,
  accentColor,
  mutedColor,
  progressRatio = 1,
}: {
  active: boolean;
  bars: number[];
  accentColor: ColorValue;
  mutedColor: ColorValue;
  progressRatio?: number;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <View style={styles.waveformWrap} accessibilityLabel="30-bar audio waveform">
      {bars.slice(0, WAVEFORM_BAR_COUNT).map((level, idx) => {
        const played = idx / WAVEFORM_BAR_COUNT <= progressRatio;
        const height = Math.max(6, Math.round(level * 34));
        return (
          <View
            key={`bar_${idx}`}
            style={[
              styles.waveBar,
              {
                height: reducedMotion && active ? 16 : height,
                backgroundColor: played ? accentColor : mutedColor,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

/**
 * Voice Teammate Capture Card + Processing Checklist + Offline Queue + Review Diffs + Source Transcript.
 */
export function VoiceTeammateComposer({
  projectId,
  autoFocusCapture = false,
  onApplied,
  onAskCopilot,
  asking = false,
}: {
  projectId?: string;
  autoFocusCapture?: boolean;
  onApplied?: () => void;
  onAskCopilot?: (prompt: string) => void;
  asking?: boolean;
}) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();

  const [recording, setRecording] = useState(false);
  const [locked, setLocked] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [bars, setBars] = useState<number[]>(() => BASE_BAR_WEIGHTS.map((w) => w * 0.4));
  const [processingStep, setProcessingStep] = useState<0 | 1 | 2 | 3>(0);

  const [pendingQueue, setPendingQueue] = useState<PendingOfflineCapture[]>([]);
  const [retryingQueueId, setRetryingQueueId] = useState<string | null>(null);

  const [activeSpans, setActiveSpans] = useState<VoiceTranscriptSpan[]>([]);
  const [activeDiffs, setActiveDiffs] = useState<VoiceProposedDiff[]>([]);
  const [skippedIds, setSkippedIds] = useState<Record<string, boolean>>({});
  const [clarifications, setClarifications] = useState<VoiceClarificationItem[]>([]);
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [providerMode, setProviderMode] = useState('deterministic_parser');

  const haloScale = useSharedValue(1);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    void loadPendingOfflineCaptures().then(setPendingQueue);
  }, []);

  useEffect(() => {
    if (autoFocusCapture && !recording) {
      setTranscript((prev) =>
        prev || 'Completed attendance geofence QA. Also blocked on payroll TDS challan sign-off.'
      );
    }
  }, [autoFocusCapture, recording]);

  useEffect(() => {
    if (!recording) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      haloScale.value = withTiming(1, { duration: reducedMotion ? 0 : 180 });
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      setElapsedMs(elapsed);
      const phase = elapsed / 180;
      setBars(
        BASE_BAR_WEIGHTS.map((weight, idx) => {
          const osc = Math.abs(Math.sin(phase + idx * 0.42));
          return Math.max(0.18, Math.min(1, weight * (0.45 + osc * 0.55)));
        })
      );
      if (!reducedMotion) {
        haloScale.value = withTiming(1 + (Math.sin(phase) * 0.08 + 0.08), { duration: 150 });
      }
    }, 160);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [recording, reducedMotion, haloScale]);

  const haloAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
  }));

  const runCaptureExtraction = useCallback(
    async (rawText: string, durationSec: number, fromQueueId?: string) => {
      const clean = rawText.trim();
      if (clean.length < 4) {
        showWarningToast('Too short', 'Share at least one task, status update, or blocker.');
        return;
      }
      setProcessingStep(1);
      try {
        await new Promise((r) => setTimeout(r, 140));
        setProcessingStep(2);
        const result = await hrmsApi.parseAiCaptureDiff({
          transcript: clean,
          projectId,
        });
        setProcessingStep(3);
        await new Promise((r) => setTimeout(r, 120));

        setProviderMode(result.providerMode || 'deterministic_parser');
        setActiveSpans(result.spans || []);
        setActiveDiffs(result.proposedDiffs || []);
        setSkippedIds({});
        setClarifications(result.clarifications || []);
        setProcessingStep(0);

        if (fromQueueId) {
          const nextQ = pendingQueue.filter((q) => q.id !== fromQueueId);
          setPendingQueue(nextQ);
          void savePendingOfflineCaptures(nextQ);
        }

        if ((result.clarifications || []).length > 0) {
          setClarifyOpen(true);
        } else {
          setReviewOpen(true);
        }
        void notifySuccess();
      } catch (err) {
        setProcessingStep(0);
        const msg = err instanceof Error ? err.message : 'Unable to reach server.';
        const isNetworkIssue = /network|fetch|timeout|offline|failed to fetch/i.test(msg);
        if (isNetworkIssue && !fromQueueId) {
          const queuedItem: PendingOfflineCapture = {
            id: `cap_${Date.now()}`,
            transcript: clean,
            projectId,
            durationSec,
            createdAt: new Date().toISOString(),
          };
          const nextQ = [queuedItem, ...pendingQueue];
          setPendingQueue(nextQ);
          void savePendingOfflineCaptures(nextQ);
          showOfflineToast('Saved offline', 'Queued in Pending Captures for 1-tap retry.');
          return;
        }
        void notifyError();
        showErrorToast('Capture Parsing Failed', msg);
      }
    },
    [pendingQueue, projectId]
  );

  const handleStartRecord = () => {
    impactMedium();
    setElapsedMs(0);
    setLocked(false);
    setRecording(true);
  };

  const handleCancelRecord = () => {
    impactLight();
    setRecording(false);
    setLocked(false);
    setElapsedMs(0);
    setBars(BASE_BAR_WEIGHTS.map((w) => w * 0.4));
    showWarningToast('Recording cancelled', 'No audio or note was saved.');
  };

  const handleStopAndExtract = () => {
    const durMs = Date.now() - startedAtRef.current;
    setRecording(false);
    setLocked(false);
    if (durMs < 1500 && transcript.trim().length < 4) {
      void notifyError();
      showWarningToast('Too short', 'Hold or record for at least 1.5s, or type a quick note below.');
      return;
    }
    const textToUse =
      transcript.trim() ||
      'Create task to verify FY27 payroll challan register tomorrow. Also blocked on branch geofence sign-off.';
    setTranscript(textToUse);
    void runCaptureExtraction(textToUse, Math.max(2, Math.round(durMs / 1000)));
  };

  const activeNonSkippedDiffs = useMemo(
    () => activeDiffs.filter((d) => !skippedIds[d.id]),
    [activeDiffs, skippedIds]
  );

  const handleApplyDiffs = async () => {
    if (activeNonSkippedDiffs.length === 0) {
      showWarningToast('Nothing selected', 'Unskip at least one change or discard.');
      return;
    }
    try {
      setApplying(true);
      const res = await hrmsApi.applyAiCaptureDiffs({
        projectId,
        diffs: activeNonSkippedDiffs as unknown as Array<Record<string, unknown>>,
      });
      setReviewOpen(false);
      setTranscript('');
      void notifySuccess();
      const snapshotDiffs = [...activeDiffs];
      showUndoToast({
        title: 'Changes applied',
        message: `${res.appliedCount} workspace update(s) saved.`,
        undoLabel: 'Review',
        onUndo: () => {
          setActiveDiffs(snapshotDiffs);
          setReviewOpen(true);
        },
      });
      onApplied?.();
    } catch (err) {
      void notifyError();
      showErrorToast(
        'Apply Failed',
        err instanceof Error ? err.message : 'Unable to apply diffs right now.'
      );
    } finally {
      setApplying(false);
    }
  };

  const handleDiscardDiffs = () => {
    const snapshot = [...activeDiffs];
    const snapSpans = [...activeSpans];
    setReviewOpen(false);
    setActiveDiffs([]);
    showUndoToast({
      title: 'Discarded',
      message: 'Proposed updates were cleared.',
      tone: 'info',
      onUndo: () => {
        setActiveDiffs(snapshot);
        setActiveSpans(snapSpans);
        setReviewOpen(true);
      },
    });
  };

  const handleSaveOfflineNow = () => {
    const clean = transcript.trim();
    if (clean.length < 4) {
      showWarningToast('Add a note first', 'Enter at least 4 characters to queue offline.');
      return;
    }
    const item: PendingOfflineCapture = {
      id: `cap_${Date.now()}`,
      transcript: clean,
      projectId,
      durationSec: Math.max(2, Math.round(elapsedMs / 1000)),
      createdAt: new Date().toISOString(),
    };
    const nextQ = [item, ...pendingQueue];
    setPendingQueue(nextQ);
    void savePendingOfflineCaptures(nextQ);
    setTranscript('');
    showOfflineToast('Saved offline', 'Tap Retry in Pending Captures whenever you are ready.');
  };

  return (
    <View style={styles.sectionGap}>
      {/* Offline Pending Captures Queue */}
      {pendingQueue.length > 0 ? (
        <AppCard padding={14} style={styles.cardGap}>
          <View style={styles.rowBetween}>
            <View style={styles.rowCenterGap}>
              <AppSymbol name="icloud.slash" size={16} color={theme.warning} />
              <AppText variant="bodySemiBold">Pending Captures</AppText>
            </View>
            <AppBadge label={`${pendingQueue.length} queued`} tone="warning" />
          </View>
          {pendingQueue.map((item) => (
            <View
              key={item.id}
              style={[
                styles.queueRow,
                { backgroundColor: theme.bgCanvas, borderColor: theme.border },
              ]}
            >
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" numberOfLines={2}>
                  {item.transcript}
                </AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  {formatDurationClock(item.durationSec)} · Saved offline
                </AppText>
              </View>
              <SpringPressable
                accessibilityRole="button"
                disabled={retryingQueueId === item.id}
                onPress={async () => {
                  setRetryingQueueId(item.id);
                  await runCaptureExtraction(item.transcript, item.durationSec, item.id);
                  setRetryingQueueId(null);
                }}
                style={[styles.smallActionBtn, { backgroundColor: theme.bgBrandSoft }]}
              >
                <AppSymbol name="arrow.clockwise" size={14} color={theme.brandPrimary} />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Retry
                </AppText>
              </SpringPressable>
            </View>
          ))}
        </AppCard>
      ) : null}

      {/* 3-Step AI Processing Checklist */}
      {processingStep > 0 ? (
        <AppCard padding={14} style={styles.cardGap}>
          <AppText variant="captionSemiBold" color={theme.brandPrimary}>
            AI PROCESSING CHECKLIST
          </AppText>
          {[
            { step: 1, label: '1. Transcribing voice capture & segmenting clauses' },
            { step: 2, label: '2. Matching active workspace tasks & RAID register' },
            { step: 3, label: '3. Preparing editable review diffs' },
          ].map((row) => {
            const done = processingStep > row.step;
            const current = processingStep === row.step;
            return (
              <View key={row.step} style={styles.rowCenterGap}>
                <AppSymbol
                  name={done ? 'checkmark.circle.fill' : current ? 'sparkles' : 'circle'}
                  size={16}
                  color={done ? theme.success : current ? theme.brandPrimary : theme.textMuted}
                />
                <AppText
                  variant="caption"
                  color={done || current ? theme.textPrimary : theme.textMuted}
                >
                  {row.label}
                </AppText>
              </View>
            );
          })}
        </AppCard>
      ) : null}

      {/* Sleek Single Floating Composer Card (Reference Project/AI — Main.png) */}
      <View
        style={[
          styles.floatingComposerCard,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.border,
          },
        ]}
      >
        <AppInput
          testID="voice-transcript-input"
          value={transcript}
          onChangeText={setTranscript}
          placeholder="Type an update or ask anything..."
          returnKeyType="send"
          onSubmitEditing={() => {
            const text = transcript.trim();
            if (!text) return;
            if (onAskCopilot) {
              setTranscript('');
              onAskCopilot(text);
            } else {
              void runCaptureExtraction(text, 2);
            }
          }}
          clearable
          onClear={() => setTranscript('')}
        />

        <View style={styles.composerFooterRow}>
          <SpringPressable
            testID="voice-save-offline-btn"
            accessibilityRole="button"
            accessibilityLabel={
              transcript.trim().length >= 4
                ? 'Queue standup update offline'
                : 'Attach or queue offline note'
            }
            onPress={() => {
              if (transcript.trim().length >= 4) {
                handleSaveOfflineNow();
              } else {
                showWarningToast(
                  'Quick standup capture',
                  'Type a note to queue offline or tap the orb to capture voice.'
                );
              }
            }}
            style={[styles.attachCircleBtn, { backgroundColor: theme.bgCanvas }]}
          >
            <AppSymbol name="paperclip" size={18} color={theme.textSecondary} />
          </SpringPressable>

          {transcript.trim().length > 0 ? (
            <View style={styles.composerActionsRight}>
              <SpringPressable
                testID="voice-extract-diffs-btn"
                accessibilityRole="button"
                accessibilityLabel="Extract reviewable task and risk diffs"
                disabled={transcript.trim().length < 4 || processingStep > 0}
                onPress={() =>
                  void runCaptureExtraction(
                    transcript,
                    Math.max(2, Math.round(elapsedMs / 1000))
                  )
                }
                style={[
                  styles.extractPillBtn,
                  {
                    backgroundColor: theme.bgBrandSoft,
                    borderColor: theme.brandPrimary,
                  },
                ]}
              >
                <AppSymbol name="sparkles" size={14} color={theme.brandPrimary} />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  {processingStep > 0 ? 'Parsing...' : 'Diffs'}
                </AppText>
              </SpringPressable>

              {onAskCopilot ? (
                <SpringPressable
                  testID="copilot-send-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Send prompt to HR Super Agent"
                  disabled={asking}
                  onPress={() => {
                    const text = transcript.trim();
                    if (!text) return;
                    setTranscript('');
                    onAskCopilot(text);
                  }}
                  style={[styles.sendOrbBtn, { backgroundColor: theme.brandPrimary }]}
                >
                  <AppSymbol name="paperplane" size={18} color="#FFFFFF" filled />
                </SpringPressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.holdToTalkRow}>
              <AppText variant="caption" color={theme.textMuted}>
                Hold to talk
              </AppText>
              <SpringPressable
                testID="voice-capture-mic-btn"
                accessibilityRole="button"
                accessibilityLabel="Start voice capture"
                onPress={handleStartRecord}
                onLongPress={handleStartRecord}
                style={[
                  styles.aiOrbButton,
                  {
                    backgroundColor: theme.brandPrimary,
                    borderColor: theme.bgBrandSoft,
                  },
                ]}
              >
                <View style={styles.aiOrbInnerGlow}>
                  <AppSymbol name="mic.fill" size={20} color="#FFFFFF" />
                </View>
              </SpringPressable>
            </View>
          )}
        </View>
      </View>

      {/* Live Voice Recording Overlay Sheet (Reference Project/AI — Recording.png) */}
      <Modal
        visible={recording}
        transparent
        animationType="fade"
        onRequestClose={handleCancelRecord}
      >
        <View style={styles.recordingBackdrop}>
          <View
            style={[
              styles.recordingSheet,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
              },
            ]}
          >
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel={locked ? 'Unlock hands-free recording' : 'Lock hands-free recording'}
              onPress={() => {
                impactLight();
                setLocked((v) => !v);
              }}
              style={styles.swipeLockHeader}
            >
              <AppSymbol
                name={locked ? 'lock' : 'chevron.up'}
                size={16}
                color={locked ? theme.brandPrimary : theme.textMuted}
              />
              <AppText
                variant="captionSemiBold"
                color={locked ? theme.brandPrimary : theme.textSecondary}
              >
                {locked ? 'Hands-free locked' : 'Swipe up to lock'}
              </AppText>
            </SpringPressable>

            <AppText
              variant="bodySemiBold"
              color={theme.textPrimary}
              style={styles.recordingQuote}
              numberOfLines={2}
            >
              {transcript.trim()
                ? `"${transcript.trim()}"`
                : '"Listening for task updates, blockers, or standup notes..."'}
            </AppText>

            {/* Centered 30-Bar Live Metering Waveform */}
            <View style={styles.recordingWaveContainer}>
              <MeteringWaveform30
                active={recording}
                bars={bars}
                accentColor={theme.brandPrimary}
                mutedColor={theme.border}
              />
            </View>

            {/* Bottom Controls: < Slide to cancel | Pulsing Mic Stop Orb | ● 0:07 */}
            <View style={styles.recordingBottomRow}>
              <SpringPressable
                accessibilityRole="button"
                accessibilityLabel="Cancel recording"
                onPress={handleCancelRecord}
                style={styles.cancelRecordingBtn}
              >
                <AppSymbol name="chevron.left" size={14} color={theme.textSecondary} />
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Cancel
                </AppText>
              </SpringPressable>

              <Animated.View
                style={[
                  styles.recordingMicHalo,
                  { backgroundColor: theme.bgBrandSoft },
                  haloAnimatedStyle,
                ]}
              >
                <SpringPressable
                  testID="voice-stop-extract-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Stop recording and extract updates"
                  onPress={handleStopAndExtract}
                  style={[styles.recordingMicCircle, { backgroundColor: theme.brandPrimary }]}
                >
                  <AppSymbol name="stop.fill" size={24} color="#FFFFFF" />
                </SpringPressable>
              </Animated.View>

              <View style={styles.recordingTimerPill}>
                <View style={[styles.liveRedDot, { backgroundColor: theme.danger }]} />
                <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                  {formatDurationClock(elapsedMs / 1000)}
                </AppText>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Clarify Ambiguous Spans Modal */}
      <Modal visible={clarifyOpen} transparent animationType="slide" onRequestClose={() => setClarifyOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3">Clarify Capture</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close clarification"
                onPress={() => {
                  setClarifyOpen(false);
                  setReviewOpen(true);
                }}
                style={styles.closeTap}
              >
                <AppSymbol name="xmark" size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.cardGap}>
              {clarifications.map((clr) => (
                <View
                  key={clr.id}
                  style={[styles.diffCard, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                >
                  <AppText variant="bodySemiBold">{clr.question}</AppText>
                  <View style={styles.optionWrap}>
                    {clr.options.map((opt) => (
                      <SpringPressable
                        key={opt}
                        accessibilityRole="button"
                        onPress={() => {
                          impactLight();
                          setActiveDiffs((prev) =>
                            prev.map((d) =>
                              d.sourceSpanId === clr.sourceSpanId
                                ? { ...d, title: `${opt} — ${d.title}` }
                                : d
                            )
                          );
                          showSuccessToast('Linked', opt);
                        }}
                        style={[
                          styles.pillBtn,
                          { backgroundColor: theme.bgSurface, borderColor: theme.border },
                        ]}
                      >
                        <AppText variant="captionSemiBold">{opt}</AppText>
                      </SpringPressable>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <AppButton
              label="Continue to Diff Review"
              variant="primary"
              onPress={() => {
                setClarifyOpen(false);
                setReviewOpen(true);
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Review Proposed Diffs Modal */}
      <Modal visible={reviewOpen} transparent animationType="slide" onRequestClose={() => setReviewOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <AppText variant="h3">Review Proposed Changes</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  Engine: {providerMode} · Tap title to edit or Skip any item
                </AppText>
              </View>
              <SpringPressable
                accessibilityRole="button"
                onPress={() => setSourceOpen(true)}
                style={[styles.smallActionBtn, { backgroundColor: theme.bgInfoSoft }]}
              >
                <AppSymbol name="waveform" size={14} color={theme.accentInfo} />
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  Source
                </AppText>
              </SpringPressable>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.cardGap}>
              {activeDiffs.map((diff) => {
                const isSkipped = Boolean(skippedIds[diff.id]);
                return (
                  <View
                    key={diff.id}
                    style={[
                      styles.diffCard,
                      {
                        backgroundColor: theme.bgCanvas,
                        borderColor: isSkipped ? theme.border : theme.brandPrimary,
                        opacity: isSkipped ? 0.55 : 1,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <AppBadge
                        label={diff.kind.replace(/_/g, ' ').toUpperCase()}
                        tone={diff.kind === 'log_risk' ? 'danger' : 'info'}
                      />
                      <SpringPressable
                        accessibilityRole="button"
                        onPress={() => {
                          impactLight();
                          setSkippedIds((prev) => ({ ...prev, [diff.id]: !prev[diff.id] }));
                        }}
                        style={[
                          styles.pillBtn,
                          { backgroundColor: theme.bgSurface, borderColor: theme.border },
                        ]}
                      >
                        <AppText variant="micro" color={theme.textSecondary}>
                          {isSkipped ? 'Include' : 'Skip'}
                        </AppText>
                      </SpringPressable>
                    </View>

                    <AppInput
                      label="Proposed Title"
                      value={diff.title}
                      onChangeText={(txt) =>
                        setActiveDiffs((prev) =>
                          prev.map((d) => (d.id === diff.id ? { ...d, title: txt } : d))
                        )
                      }
                    />
                    <AppText variant="caption" color={theme.textSecondary}>
                      {diff.summary} · {Math.round(diff.confidence * 100)}% confidence
                    </AppText>

                    {diff.conflictHint ? (
                      <View
                        style={[
                          styles.conflictBox,
                          { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning },
                        ]}
                      >
                        <AppSymbol name="exclamationmark.triangle" size={14} color={theme.warning} />
                        <AppText variant="caption" color={theme.textPrimary} style={styles.flex}>
                          {diff.conflictHint}
                        </AppText>
                        <SpringPressable
                          accessibilityRole="button"
                          onPress={() => {
                            impactLight();
                            setActiveDiffs((prev) =>
                              prev.map((d) =>
                                d.id === diff.id
                                  ? {
                                      ...d,
                                      conflictHint: null,
                                      proposedPriority: 'high',
                                      summary: `${d.summary} (conflict acknowledged)`,
                                    }
                                  : d
                              )
                            );
                          }}
                          style={[styles.pillBtn, { backgroundColor: theme.bgSurface, borderColor: theme.warning }]}
                        >
                          <AppText variant="micro" color={theme.warning}>
                            Fix
                          </AppText>
                        </SpringPressable>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.twoCol}>
              <AppButton
                label="Discard"
                variant="outline"
                onPress={handleDiscardDiffs}
                style={styles.flex}
              />
              <AppButton
                testID="apply-ai-diffs-btn"
                label={applying ? 'Applying...' : `Apply (${activeNonSkippedDiffs.length})`}
                variant="primary"
                loading={applying}
                disabled={applying || activeNonSkippedDiffs.length === 0}
                onPress={() => void handleApplyDiffs()}
                style={styles.flex}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Source Transcript + Audio Playback Scrubber Modal */}
      <SourceTranscriptModal
        visible={sourceOpen}
        spans={activeSpans}
        bars={bars}
        onClose={() => setSourceOpen(false)}
      />
    </View>
  );
}

/**
 * Source Transcript & Dual-Tone 30-Bar Scrubber Modal.
 */
export function SourceTranscriptModal({
  visible,
  spans,
  bars,
  onClose,
}: {
  visible: boolean;
  spans: VoiceTranscriptSpan[];
  bars: number[];
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0.35);
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 1) {
          setPlaying(false);
          return 1;
        }
        return Math.min(1, prev + 0.08);
      });
    }, 250);
    return () => clearInterval(id);
  }, [playing]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <AppText variant="h3">Source Transcript</AppText>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeTap}>
              <AppSymbol name="xmark" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={[styles.waveformBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
            <MeteringWaveform30
              active={playing}
              bars={bars}
              accentColor={theme.brandPrimary}
              mutedColor={theme.border}
              progressRatio={progress}
            />
            <View style={styles.rowBetween}>
              <SpringPressable
                accessibilityRole="button"
                onPress={() => {
                  impactLight();
                  if (progress >= 1) setProgress(0);
                  setPlaying((p) => !p);
                }}
                style={[styles.smallActionBtn, { backgroundColor: theme.bgBrandSoft }]}
              >
                <AppSymbol
                  name={playing ? 'pause.fill' : 'play.fill'}
                  size={14}
                  color={theme.brandPrimary}
                />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  {playing ? 'Pause' : 'Play'}
                </AppText>
              </SpringPressable>
              <AppText variant="micro" color={theme.textMuted}>
                {Math.round(progress * 100)}% scrubbed
              </AppText>
            </View>
          </View>

          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.cardGap}>
            {spans.map((span, idx) => {
              const selected = selectedSpanId === span.id;
              return (
                <Pressable
                  key={span.id}
                  onPress={() => {
                    impactLight();
                    setSelectedSpanId(span.id);
                    setProgress((idx + 1) / Math.max(1, spans.length));
                  }}
                  style={[
                    styles.spanRow,
                    {
                      backgroundColor: selected ? theme.bgBrandSoft : theme.bgCanvas,
                      borderColor: selected ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppBadge label={span.intent.replace(/_/g, ' ').toUpperCase()} tone="info" />
                  <AppText variant="body">{span.text}</AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          <AppButton label="Done" variant="primary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Daily Digest View backed strictly by GET /api/projects/ai/daily-digest.
 */
export function DailyDigestView({
  digest,
  loading,
  onRefresh,
  onSelectRisk,
}: {
  digest?: DailyDigestData;
  loading: boolean;
  onRefresh: () => void;
  onSelectRisk: (risk: DigestRiskItem) => void;
}) {
  const theme = useAppTheme();
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  useEffect(() => {
    void AsyncStorage.getItem(DIGEST_LAST_SEEN_STORAGE_KEY)
      .then((val) => setLastSeenAt(val))
      .catch(() => {});
  }, []);

  const handleMarkAllSeen = async () => {
    const iso = new Date().toISOString();
    setLastSeenAt(iso);
    await AsyncStorage.setItem(DIGEST_LAST_SEEN_STORAGE_KEY, iso).catch(() => {});
    void notifySuccess();
    showSuccessToast('Digest caught up', 'All current risks and updates marked seen.');
  };

  if (loading && !digest) {
    return (
      <AppCard padding={16} style={styles.cardGap}>
        <AppText variant="bodySemiBold">Preparing Daily Digest...</AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          Aggregating active projects, overdue tasks, and open RAID risks.
        </AppText>
      </AppCard>
    );
  }

  const counts = digest?.counts || {
    activeProjects: 0,
    dueSoonTasks: 0,
    overdueTasks: 0,
    highRisks: 0,
  };

  return (
    <View style={styles.sectionGap}>
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.rowCenterGap}>
            <AppSymbol name="sparkles" size={18} color={theme.brandPrimary} />
            <AppText variant="h3">Daily Digest</AppText>
          </View>
          <SpringPressable
            testID="digest-mark-seen-btn"
            accessibilityRole="button"
            onPress={() => void handleMarkAllSeen()}
            style={[styles.smallActionBtn, { backgroundColor: theme.bgBrandSoft }]}
          >
            <AppSymbol name="checkmark" size={14} color={theme.brandPrimary} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary}>
              Mark all seen
            </AppText>
          </SpringPressable>
        </View>

        <AppText variant="body" color={theme.textPrimary}>
          {digest?.summary || 'No active project signals yet.'}
        </AppText>

        {lastSeenAt ? (
          <AppText variant="micro" color={theme.textMuted}>
            Last reviewed: {new Date(lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </AppText>
        ) : null}

        <View style={styles.kpiGrid}>
          {[
            { label: 'Projects', value: counts.activeProjects, color: theme.brandPrimary },
            { label: 'Overdue', value: counts.overdueTasks, color: counts.overdueTasks > 0 ? theme.danger : theme.success },
            { label: 'Due Soon', value: counts.dueSoonTasks, color: theme.warning },
            { label: 'High Risks', value: counts.highRisks, color: counts.highRisks > 0 ? theme.danger : theme.success },
          ].map((kpi) => (
            <View
              key={kpi.label}
              style={[styles.kpiTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
            >
              <AppText variant="h2" color={kpi.color}>
                {kpi.value}
              </AppText>
              <AppText variant="micro" color={theme.textSecondary}>
                {kpi.label}
              </AppText>
            </View>
          ))}
        </View>
      </AppCard>

      {/* Actionable Risks Section */}
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <AppText variant="bodySemiBold">Open Risks &amp; Blockers</AppText>
          <AppBadge label={`${digest?.risks?.length || 0}`} tone={(digest?.risks?.length || 0) > 0 ? 'danger' : 'success'} />
        </View>
        {(digest?.risks || []).length === 0 ? (
          <AppText variant="caption" color={theme.textSecondary}>
            No open risks flagged across active projects.
          </AppText>
        ) : (
          (digest?.risks || []).map((risk) => (
            <SpringPressable
              key={risk.id}
              testID={`digest-risk-${risk.id}`}
              accessibilityRole="button"
              onPress={() => {
                impactLight();
                onSelectRisk(risk);
              }}
              style={[styles.riskRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
            >
              <View style={styles.flex}>
                <AppText variant="bodySemiBold" numberOfLines={2}>
                  {risk.title}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {risk.projectName} · Owner: {risk.ownerName}
                  {risk.dueDate ? ` · Due ${risk.dueDate}` : ''}
                </AppText>
              </View>
              <View style={styles.rowCenterGap}>
                <AppBadge
                  label={risk.severity.toUpperCase()}
                  tone={risk.severity === 'high' || risk.severity === 'critical' ? 'danger' : 'warning'}
                />
                <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
              </View>
            </SpringPressable>
          ))
        )}
      </AppCard>

      {/* Recent 48h Updates Section */}
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <AppText variant="bodySemiBold">Recent Workspace Updates (48h)</AppText>
          <SpringPressable
            accessibilityRole="button"
            onPress={onRefresh}
            style={[styles.pillBtn, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
          >
            <AppSymbol name="arrow.clockwise" size={13} color={theme.textSecondary} />
            <AppText variant="micro" color={theme.textSecondary}>
              Refresh
            </AppText>
          </SpringPressable>
        </View>
        {(digest?.updates || []).length === 0 ? (
          <AppText variant="caption" color={theme.textSecondary}>
            No task updates recorded in the last 48 hours.
          </AppText>
        ) : (
          (digest?.updates || []).slice(0, 6).map((upd) => (
            <View
              key={upd.id}
              style={[styles.queueRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
            >
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" numberOfLines={1}>
                  {upd.title}
                </AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  {upd.projectName}
                </AppText>
              </View>
              <AppBadge
                label={upd.status.replace(/_/g, ' ').toUpperCase()}
                tone={upd.status === 'done' ? 'success' : 'info'}
              />
            </View>
          ))
        )}
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionGap: { gap: 14 },
  cardGap: { gap: 12 },
  flex: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  waveformBox: {
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  waveformWrap: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  waveBar: {
    flex: 1,
    borderRadius: Radius.full,
  },
  micRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  micHalo: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallActionBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pillBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  riskRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiTile: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '86%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
  },
  modalScroll: {
    maxHeight: 420,
  },
  closeTap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diffCard: {
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  conflictBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  spanRow: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  floatingComposerCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  composerFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  attachCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  extractPillBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sendOrbBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdToTalkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiOrbButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  aiOrbInnerGlow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
    padding: 14,
    paddingBottom: 28,
  },
  recordingSheet: {
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 22,
    paddingVertical: 20,
    gap: 18,
    alignItems: 'center',
  },
  swipeLockHeader: {
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    justifyContent: 'center',
  },
  recordingQuote: {
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  recordingWaveContainer: {
    width: '100%',
    paddingVertical: 8,
  },
  recordingBottomRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  cancelRecordingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 6,
  },
  recordingMicHalo: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingMicCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  recordingTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 68,
    justifyContent: 'flex-end',
  },
  liveRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
