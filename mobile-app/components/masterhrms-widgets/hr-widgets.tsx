import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Circle, Line, Path } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ResponsiveSvg } from '@/components/ui/responsive-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import {
  formatCompactCurrency,
  MasterHrmsAvatar,
  MasterHrmsCard,
  MasterHrmsHeader,
  useMasterHrmsColors,
} from './primitives';
import type {
  MasterHrmsAttritionData,
  MasterHrmsEnpsData,
  MasterHrmsLeaveQueueItem,
  MasterHrmsLeaveRequestsData,
  MasterHrmsOnboardingData,
  MasterHrmsOnboardingTask,
  MasterHrmsOpenRolesData,
  MasterHrmsOrgChartData,
  MasterHrmsPayrollRunData,
  MasterHrmsWhosOutData,
  WhosOutReason,
} from './types';

const AnimatedPath = createAnimatedSvgComponent(Path);
const AnimatedCircle = createAnimatedSvgComponent(Circle);

/* ============================================================================
 * 1. WHO'S OUT (Small 1x1 — tap to cycle Today / Tomorrow / Friday)
 * ========================================================================== */
export function NativeWhosOutWidget({
  data,
  title = "Who's Out",
  index = 0,
  cardWidth,
}: {
  data: MasterHrmsWhosOutData;
  title?: string;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [page, setPage] = useState(0);

  const pages = data.pages.length > 0 ? data.pages : [{ label: 'Today', date: 'Today', people: [] }];
  const safePage = page % pages.length;
  const p = pages[safePage];
  const staff = Math.max(data.staffCount, 1);
  const pct = Math.round((p.people.length / staff) * 100);
  const slots = 8;
  const overflow = p.people.length > slots;
  const shown = overflow ? p.people.slice(0, slots - 1) : p.people;

  const reasonColor = (r: WhosOutReason) =>
    r === 'sick' ? c.orange : r === 'parental' ? c.pink : r === 'travel' ? c.indigo : c.teal;

  return (
    <MasterHrmsCard
      index={index}
      pressable
      onPress={() => {
        impactLight();
        setPage((n) => (n + 1) % pages.length);
      }}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <MasterHrmsHeader symbol="calendar" tint={c.teal} title={title} subtitle={p.date} />

      <View style={styles.whosOutCountRow}>
        <AppText variant="h1" color={theme.textPrimary} tabular style={styles.bigMetric}>
          {p.people.length}
        </AppText>
        <View style={styles.whosOutMeta}>
          <AppText variant="caption" color={c.tealText} style={styles.boldText}>
            {p.label}
          </AppText>
          <AppText variant="caption" color={theme.textMuted} tabular>
            {pct}% of {data.staffCount}
          </AppText>
        </View>
      </View>

      <View style={styles.whosOutBody}>
        {p.people.length === 0 ? (
          <View style={[styles.emptyMiniPill, { backgroundColor: c.fillSubtle }]}>
            <AppSymbol name="checkmark.circle" size={16} color={c.green} filled />
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              Full team in
            </AppText>
          </View>
        ) : (
          <Animated.View key={safePage} entering={FadeIn.duration(220)} style={styles.avatarGrid}>
            {shown.map((person) => (
              <MasterHrmsAvatar
                key={person.id}
                name={person.name}
                uri={person.avatarUrl}
                size={28}
                dotColor={reasonColor(person.reason)}
              />
            ))}
            {overflow ? (
              <View style={[styles.overflowBadge, { backgroundColor: c.fillSoft }]}>
                <AppText variant="caption" color={theme.textSecondary} style={styles.boldText}>
                  +{p.people.length - shown.length}
                </AppText>
              </View>
            ) : null}
          </Animated.View>
        )}
      </View>

      <View style={styles.dotsRow}>
        {pages.map((pg, idx) => (
          <View
            key={pg.label}
            style={[
              styles.pageDot,
              {
                width: idx === safePage ? 14 : 6,
                backgroundColor: idx === safePage ? c.teal : c.fillTrack,
              },
            ]}
          />
        ))}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 2. PAYROLL RUN (Small 1x1 — live countdown + 1.2s hold-to-approve sweep)
 * ========================================================================== */
export function NativePayrollRunWidget({
  data,
  index = 0,
  cardWidth,
  onApprove,
  onReopen,
}: {
  data: MasterHrmsPayrollRunData;
  index?: number;
  cardWidth?: number;
  onApprove?: (runId: string) => Promise<void> | void;
  onReopen?: (runId: string) => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [left, setLeft] = useState(data.cutoffSeconds);
  const [approved, setApproved] = useState(data.approved);
  const [holding, setHolding] = useState(false);
  const [btnWidth, setBtnWidth] = useState(140);
  const holdProgress = useSharedValue(0);

  useEffect(() => {
    setApproved(data.approved);
    setLeft(data.cutoffSeconds);
  }, [data.approved, data.cutoffSeconds]);

  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const completeHold = () => {
    setHolding(false);
    setApproved(true);
    void notifySuccess();
    if (data.runId && onApprove) {
      Promise.resolve(onApprove(data.runId)).catch(() => {
        setApproved(false);
        void notifyError();
      });
    }
  };

  const handlePressIn = () => {
    if (approved || !data.runId) return;
    setHolding(true);
    impactLight();
    holdProgress.value = withTiming(
      1,
      { duration: 1200, easing: Easing.linear },
      (finished) => {
        if (finished) {
          holdProgress.value = 0;
          runOnJS(completeHold)();
        }
      }
    );
  };

  const handlePressOut = () => {
    if (approved) return;
    setHolding(false);
    holdProgress.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) });
  };

  const fillStyle = useAnimatedStyle(() => ({
    width: holdProgress.value * btnWidth,
  }));

  const h = Math.floor(left / 3600);
  const m = String(Math.floor((left % 3600) / 60)).padStart(2, '0');
  const s = String(left % 60).padStart(2, '0');

  return (
    <MasterHrmsCard
      index={index}
      glowColor={c.green}
      glowActive={holding}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <MasterHrmsHeader symbol="banknote" tint={c.green} title="Payroll" subtitle={data.payDateLabel} />

      <AppText variant="h2" color={theme.textPrimary} tabular numberOfLines={1} style={styles.payrollGross}>
        {formatCompactCurrency(data.grossAmount, data.currency)}
      </AppText>

      <View style={styles.payrollSubRow}>
        {approved ? (
          <View style={styles.inlineRow}>
            <AppSymbol name="lock" size={11} color={c.green} filled />
            <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
              Locked · {data.headcount}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={theme.textMuted} tabular numberOfLines={1}>
            Cut-off{' '}
            <AppText variant="caption" color={c.orangeText} tabular style={styles.boldText}>
              {h}:{m}:{s}
            </AppText>
          </AppText>
        )}
      </View>

      <View
        style={[
          styles.exceptionPill,
          {
            backgroundColor:
              data.exceptions.length > 0 ? 'rgba(255,149,0,0.14)' : 'rgba(52,199,89,0.14)',
          },
        ]}
      >
        <AppSymbol
          name={data.exceptions.length > 0 ? 'exclamationmark.triangle' : 'checkmark'}
          size={11}
          color={data.exceptions.length > 0 ? c.orangeText : c.greenText}
          filled
        />
        <AppText
          variant="caption"
          color={data.exceptions.length > 0 ? c.orangeText : c.greenText}
          style={styles.boldText}
          numberOfLines={1}
        >
          {data.exceptions.length > 0
            ? `${data.exceptions.length} ${data.exceptions.length === 1 ? 'exception' : 'exceptions'}`
            : `${data.periodLabel} ready`}
        </AppText>
      </View>

      <View style={styles.payrollActionSlot}>
        {approved ? (
          <View style={styles.approvedRow}>
            <View style={[styles.approvedBadge, { backgroundColor: 'rgba(52,199,89,0.16)' }]}>
              <AppSymbol name="checkmark" size={12} color={c.greenText} weight="bold" />
              <AppText variant="caption" color={c.greenText} style={styles.boldText}>
                Approved
              </AppText>
            </View>
            <Pressable
              onPress={() => {
                impactLight();
                setApproved(false);
                if (data.runId && onReopen) {
                  Promise.resolve(onReopen(data.runId)).catch(() => setApproved(true));
                }
              }}
              style={[styles.undoBtn, { backgroundColor: c.fillSoft }]}
              accessibilityLabel="Reopen payroll run"
            >
              <AppSymbol name="arrow.uturn.backward" size={13} color={theme.textSecondary} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            disabled={!data.runId}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            onLayout={(e) => setBtnWidth(e.nativeEvent.layout.width)}
            style={[
              styles.holdBtn,
              {
                backgroundColor: 'rgba(52,199,89,0.15)',
                opacity: data.runId ? 1 : 0.55,
              },
            ]}
          >
            <Animated.View style={[styles.holdFill, { backgroundColor: c.greenDeep }, fillStyle]} />
            <AppText
              variant="caption"
              color={holding ? theme.textOnBrand : c.greenText}
              style={styles.boldText}
            >
              {!data.runId ? 'No active run' : holding ? 'Keep holding…' : 'Hold to approve'}
            </AppText>
          </Pressable>
        )}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 3. LEAVE REQUESTS (Medium 2x1 — queue + 7-day shift cover dots + conflict)
 * ========================================================================== */
export function NativeLeaveRequestWidget({
  data,
  index = 0,
  onDecision,
}: {
  data: MasterHrmsLeaveRequestsData;
  index?: number;
  onDecision?: (leaveId: string, action: 'approve' | 'reject') => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [queue, setQueue] = useState<MasterHrmsLeaveQueueItem[]>(data.queue);
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'approved' | 'declined'>('idle');
  const [approvedLocal, setApprovedLocal] = useState<MasterHrmsLeaveQueueItem[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQueue(data.queue);
  }, [data.queue]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const req = queue[0] || null;
  const team = data.team;
  const minCover = data.minOnShift;

  const offOn = (d: number) => {
    const off = (data.booked[d] ?? []).map((b) => ({ id: b.employeeId, why: b.why }));
    for (const a of approvedLocal) {
      if (a.dayIndices.includes(d) && !off.some((o) => o.id === a.employeeId)) {
        off.push({ id: a.employeeId, why: a.kind.toLowerCase() });
      }
    }
    if (req && phase !== 'declined' && req.dayIndices.includes(d)) {
      if (!off.some((o) => o.id === req.employeeId)) {
        off.push({ id: req.employeeId, why: 'pending' });
      }
    }
    return off;
  };

  const conflict =
    req && team.length > 0
      ? req.dayIndices.find((d) => Math.max(0, team.length - offOn(d).length) < minCover)
      : undefined;

  const commitDecision = (action: 'approve' | 'reject') => {
    if (!req) return;
    setPhase(action === 'approve' ? 'approved' : 'declined');
    void notifySuccess();
    const current = req;
    if (onDecision) {
      Promise.resolve(onDecision(current.id, action)).catch(() => void notifyError());
    }
    timerRef.current = setTimeout(() => {
      if (action === 'approve') setApprovedLocal((a) => [...a, current]);
      setQueue((q) => q.slice(1));
      setPhase('idle');
    }, 850);
  };

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="person.check"
        tint={c.orange}
        title="Leave Requests"
        subtitle={`${data.departmentName} · min ${minCover} on shift`}
        extra={
          <View style={[styles.countChip, { backgroundColor: c.fillSoft }]}>
            <AppText variant="caption" color={theme.textSecondary} tabular style={styles.boldText}>
              {queue.length} pending
            </AppText>
          </View>
        }
      />

      <View style={styles.leaveReqRow}>
        {req ? (
          <>
            <MasterHrmsAvatar name={req.employeeName} uri={req.avatarUrl} size={36} />
            <View style={styles.flexOne}>
              <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                {req.employeeName}{' '}
                <AppText variant="caption" color={theme.textMuted}>
                  · {req.kind}
                </AppText>
              </AppText>
              <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
                {req.range} · {req.daysCount}d · {req.balance}
              </AppText>
            </View>
            {phase === 'approved' || phase === 'declined' ? (
              <View
                style={[
                  styles.decisionPill,
                  {
                    backgroundColor:
                      phase === 'approved' ? 'rgba(52,199,89,0.16)' : c.fillSoft,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  color={phase === 'approved' ? c.greenText : theme.textSecondary}
                  style={styles.boldText}
                >
                  {phase === 'approved' ? 'Approved' : 'Declined'}
                </AppText>
              </View>
            ) : phase === 'confirm' ? (
              <View style={styles.actionBtns}>
                <Pressable
                  onPress={() => setPhase('idle')}
                  style={[styles.circleBtn, { backgroundColor: c.fillSoft }]}
                >
                  <AppSymbol name="xmark" size={12} color={theme.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() => commitDecision('approve')}
                  style={[styles.pillBtn, { backgroundColor: c.red }]}
                >
                  <AppText variant="caption" color={theme.textOnBrand} style={styles.boldText}>
                    Anyway
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <View style={styles.actionBtns}>
                <Pressable
                  onPress={() => commitDecision('reject')}
                  style={[styles.circleBtn, { backgroundColor: c.fillSoft }]}
                  accessibilityLabel="Decline leave request"
                >
                  <AppSymbol name="xmark" size={12} color={theme.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (conflict !== undefined) {
                      impactLight();
                      setPhase('confirm');
                    } else {
                      commitDecision('approve');
                    }
                  }}
                  style={[styles.pillBtn, { backgroundColor: conflict !== undefined ? c.orange : c.blue }]}
                >
                  <AppSymbol
                    name={conflict !== undefined ? 'exclamationmark.triangle' : 'checkmark'}
                    size={11}
                    color={theme.textOnBrand}
                    filled
                  />
                  <AppText variant="caption" color={theme.textOnBrand} style={styles.boldText}>
                    Approve
                  </AppText>
                </Pressable>
              </View>
            )}
          </>
        ) : (
          <View style={styles.inlineRow}>
            <AppSymbol name="checkmark.circle" size={20} color={c.green} filled />
            <View>
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                All requests handled
              </AppText>
              <AppText variant="caption" color={theme.textMuted}>
                Cover holds at {minCover}+ every working day
              </AppText>
            </View>
          </View>
        )}
      </View>

      <View style={styles.coverHeader}>
        <AppText variant="caption" color={theme.textMuted}>
          Team cover
        </AppText>
        {conflict !== undefined && phase !== 'declined' ? (
          <View style={styles.inlineRow}>
            <AppSymbol name="exclamationmark.triangle" size={11} color={c.red} filled />
            <AppText variant="caption" color={c.red} style={styles.boldText}>
              {data.days[conflict]} drops to {Math.max(0, team.length - offOn(conflict).length)}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.coverGrid}>
        {data.days.map((label, d) => {
          const off = offOn(d);
          const on = Math.max(0, team.length - off.length);
          const short = team.length > 0 && on < minCover;
          const pending = Boolean(req && phase !== 'declined' && req.dayIndices.includes(d));
          return (
            <View
              key={label}
              style={[
                styles.coverDayBox,
                {
                  backgroundColor: short
                    ? 'rgba(255,59,48,0.12)'
                    : pending
                      ? 'rgba(255,149,0,0.12)'
                      : c.fillSubtle,
                  borderColor: short ? 'rgba(255,59,48,0.4)' : 'transparent',
                  borderWidth: short ? 1 : 0,
                },
              ]}
            >
              <AppText variant="caption" color={theme.textMuted} style={styles.coverDayText} numberOfLines={1}>
                {label.split(' ')[0]}
              </AppText>
              <View style={styles.coverDotsWrap}>
                {team.slice(0, 5).map((m) => {
                  const o = off.find((x) => x.id === m.id);
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.coverDot,
                        {
                          backgroundColor: !o
                            ? c.teal
                            : o.why === 'pending'
                              ? c.orange
                              : c.fillTrack,
                        },
                      ]}
                    />
                  );
                })}
              </View>
              <AppText
                variant="caption"
                color={short ? c.red : theme.textPrimary}
                tabular
                style={styles.coverCount}
              >
                {on}/{team.length}
              </AppText>
            </View>
          );
        })}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 4. ONBOARDING TRACK (Medium 2x1 — 5-day progress line, interactive chips, Nudge)
 * ========================================================================== */
function categorySymbol(category: string): AppSymbolName {
  const s = category.toLowerCase();
  if (s.includes('it') || s.includes('laptop')) return 'laptop';
  if (s.includes('sso') || s.includes('key')) return 'key';
  if (s.includes('sec') || s.includes('bgv')) return 'shield.checkmark';
  if (s.includes('team')) return 'person.2';
  if (s.includes('chat')) return 'bubble';
  if (s.includes('target') || s.includes('goal')) return 'target';
  return 'doc';
}

export function NativeOnboardingWidget({
  data,
  index = 0,
  titleSuffix = 'first week',
  onNudge,
}: {
  data: MasterHrmsOnboardingData;
  index?: number;
  titleSuffix?: string;
  onNudge?: (task: MasterHrmsOnboardingTask, hireName: string) => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [selected, setSelected] = useState<MasterHrmsOnboardingTask | null>(null);
  const [nudgeState, setNudgeState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const trackPct = useSharedValue(0);

  const days = data.days;
  const allTasks = days.flatMap((d) => d.tasks);
  const defaultTask =
    allTasks.find((t) => t.status === 'blocked') ||
    allTasks.find((t) => t.status === 'active') ||
    allTasks[0] ||
    null;
  const activeTask = selected ?? defaultTask;
  const todayIdx = Math.max(0, Math.min(Math.max(days.length - 1, 0), data.todayIndex));

  useEffect(() => {
    const ratio = days.length > 0 ? (todayIdx + 0.5) / days.length : 0;
    trackPct.value = withDelay(220, withSpring(ratio, { damping: 18, stiffness: 80 }));
  }, [days.length, todayIdx, trackPct]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${Math.round(trackPct.value * 100)}%`,
  }));

  const handleNudge = async () => {
    if (!activeTask || nudgeState !== 'idle' || !onNudge) return;
    setNudgeState('sending');
    try {
      await onNudge(activeTask, data.hireName);
      void notifySuccess();
      setNudgeState('sent');
    } catch {
      void notifyError();
      setNudgeState('idle');
    }
  };

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        tint="transparent"
        leading={<MasterHrmsAvatar name={data.hireName} uri={data.hireAvatarUrl} size={28} />}
        title={data.hasHire ? `${data.hireName} · ${titleSuffix}` : data.hireName}
        subtitle={data.hireDepartment ? `${data.hireRole} · ${data.hireDepartment}` : data.hireRole}
        extra={
          <View style={styles.rightAlign}>
            <AppText variant="h3" color={theme.textPrimary} tabular>
              {data.doneCount}
              <AppText variant="caption" color={theme.textMuted}>
                /{data.totalCount}
              </AppText>
            </AppText>
            <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
              tasks done
            </AppText>
          </View>
        }
      />

      {days.length === 0 ? (
        <View style={[styles.emptyBlock, { backgroundColor: c.fillSubtle }]}>
          <AppSymbol name="checkmark.circle" size={18} color={c.green} filled />
          <AppText variant="caption" color={theme.textSecondary}>
            All onboarding tasks complete
          </AppText>
        </View>
      ) : (
        <>
          <View style={styles.trackLabelsRow}>
            {days.map((d, i) => (
              <AppText
                key={`${d.label}-${i}`}
                variant="caption"
                color={i === todayIdx ? c.blue : theme.textMuted}
                style={[styles.trackDayLabel, i === todayIdx && styles.boldText]}
                numberOfLines={1}
              >
                {i === todayIdx ? 'Today' : d.label.split(' ')[0]}
              </AppText>
            ))}
          </View>

          <View style={styles.trackBarWrap}>
            <View style={[styles.trackBg, { backgroundColor: c.fillTrack }]} />
            <Animated.View style={[styles.trackFill, { backgroundColor: c.green }, progressStyle]} />
            <View style={styles.trackDotsRow}>
              {days.map((d, i) => (
                <View key={`dot-${i}`} style={styles.trackDotCell}>
                  <View
                    style={[
                      styles.trackDot,
                      {
                        backgroundColor:
                          i < todayIdx ? c.green : i === todayIdx ? c.blue : c.fillTrack,
                        borderColor: theme.bgSurface,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          </View>

          <View style={styles.chipsGrid}>
            {days.map((d, di) => (
              <View key={`chips-${di}`} style={styles.chipsCol}>
                {d.tasks.map((task) => {
                  const isOn = activeTask?.id === task.id;
                  const bg =
                    task.status === 'done'
                      ? 'rgba(52,199,89,0.16)'
                      : task.status === 'active'
                        ? 'rgba(0,122,255,0.16)'
                        : task.status === 'blocked'
                          ? c.red
                          : c.fillSoft;
                  const fg =
                    task.status === 'done'
                      ? c.greenText
                      : task.status === 'active'
                        ? c.blue
                        : task.status === 'blocked'
                          ? theme.textOnBrand
                          : theme.textMuted;
                  return (
                    <Pressable
                      key={task.id}
                      onPress={() => {
                        impactLight();
                        setSelected(task);
                      }}
                      style={[
                        styles.taskChip,
                        {
                          backgroundColor: bg,
                          borderColor: isOn ? fg : 'transparent',
                          borderWidth: isOn ? 1.5 : 0,
                        },
                      ]}
                    >
                      <AppSymbol name={categorySymbol(task.category)} size={12} color={fg} />
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          {activeTask ? (
            <View style={[styles.trackFooter, { borderTopColor: c.ringBorder }]}>
              <View style={styles.flexOne}>
                <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.boldText}>
                  {activeTask.name}{' '}
                  <AppText variant="caption" color={theme.textMuted}>
                    · {activeTask.owner}
                  </AppText>
                </AppText>
                <AppText
                  variant="caption"
                  color={
                    activeTask.status === 'blocked'
                      ? nudgeState === 'sent'
                        ? theme.textSecondary
                        : c.red
                      : activeTask.status === 'active'
                        ? c.blue
                        : theme.textMuted
                  }
                  numberOfLines={1}
                >
                  {activeTask.status === 'blocked' && nudgeState === 'sent'
                    ? `Reminder sent to ${activeTask.owner}`
                    : activeTask.note}
                </AppText>
              </View>
              {activeTask.status === 'blocked' && onNudge ? (
                nudgeState === 'sent' ? (
                  <View style={[styles.decisionPill, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
                    <AppText variant="caption" color={c.greenText} style={styles.boldText}>
                      Nudged
                    </AppText>
                  </View>
                ) : (
                  <Pressable
                    onPress={handleNudge}
                    disabled={nudgeState === 'sending'}
                    style={[styles.pillBtn, { backgroundColor: 'rgba(255,59,48,0.14)' }]}
                  >
                    <AppSymbol name="paperplane" size={11} color={c.red} />
                    <AppText variant="caption" color={c.red} style={styles.boldText}>
                      {nudgeState === 'sending' ? '…' : 'Nudge'}
                    </AppText>
                  </Pressable>
                )
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 5. OPEN ROLES PIPELINE (Medium 2x1 — tap stage to highlight & total)
 * ========================================================================== */
export function NativeOpenRolesWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsOpenRolesData;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [stage, setStage] = useState<number | null>(null);

  const stages = [
    { label: 'Applied', bar: c.fillTrack, text: theme.textSecondary },
    { label: 'Screen', bar: c.blue, text: c.blue },
    { label: 'Interview', bar: c.indigo, text: c.indigo },
    { label: 'Offer', bar: c.green, text: c.greenText },
  ] as const;

  const roles = data.roles;
  const maxPerStage = stages.map((_, s) => Math.max(1, ...roles.map((r) => r.pipe[s])));
  const totals = stages.map((_, s) => roles.reduce((n, r) => n + r.pipe[s], 0));

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="briefcase"
        tint={c.indigo}
        title="Open Roles"
        subtitle="Applied · Screen · Interview · Offer"
        extra={
          <View style={styles.rightAlign}>
            <AppText
              variant="caption"
              color={stage === null ? theme.textMuted : stages[stage].text}
              style={styles.tinyLabel}
            >
              {stage === null ? `${data.openReqs} open reqs` : stages[stage].label}
            </AppText>
            <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
              {stage === null ? roles.length : totals[stage]}{' '}
              <AppText variant="caption" color={theme.textMuted}>
                {stage === null ? 'priority' : 'people'}
              </AppText>
            </AppText>
          </View>
        }
      />

      {roles.length === 0 ? (
        <View style={[styles.emptyBlock, { backgroundColor: c.fillSubtle }]}>
          <AppSymbol name="briefcase" size={18} color={c.indigo} />
          <AppText variant="caption" color={theme.textSecondary}>
            No open requisitions yet
          </AppText>
        </View>
      ) : (
        <View style={styles.rolesList}>
          {roles.map((r, ri) => {
            const stale = r.days > data.staleThreshold;
            return (
              <View
                key={r.id}
                style={[
                  styles.roleRow,
                  ri > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.ringBorder },
                ]}
              >
                <View style={styles.roleTopLine}>
                  <MasterHrmsAvatar name={r.manager} uri={r.managerAvatarUrl} size={24} />
                  <View style={styles.flexOne}>
                    <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.boldText}>
                      {r.title}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted} numberOfLines={1} style={styles.tinyLabel}>
                      {r.team}
                    </AppText>
                  </View>
                  <View
                    style={[
                      styles.daysBadge,
                      { backgroundColor: stale ? 'rgba(255,59,48,0.14)' : c.fillSoft },
                    ]}
                  >
                    <AppText
                      variant="caption"
                      color={stale ? c.red : theme.textSecondary}
                      tabular
                      style={styles.tinyBold}
                    >
                      {r.days}d
                    </AppText>
                  </View>
                </View>

                <View style={styles.stageCols}>
                  {r.pipe.map((n, s) => {
                    const on = stage === s;
                    return (
                      <Pressable
                        key={s}
                        accessibilityRole="button"
                        accessibilityLabel={`${stages[s].label}: ${n}`}
                        onPress={() => {
                          impactLight();
                          setStage(on ? null : s);
                        }}
                        style={[styles.stageCol, on && { backgroundColor: c.fillSoft }]}
                      >
                        <AppText
                          variant="caption"
                          color={n === 0 ? theme.textMuted : on ? stages[s].text : theme.textPrimary}
                          tabular
                          style={styles.stageNum}
                        >
                          {n}
                        </AppText>
                        <View style={[styles.stageBarBg, { backgroundColor: c.fillSubtle }]}>
                          <View
                            style={[
                              styles.stageBarFill,
                              {
                                width: `${Math.round((n / maxPerStage[s]) * 100)}%`,
                                backgroundColor: stages[s].bar,
                              },
                            ]}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 6. eNPS HALF-ARC GAUGE (Small 1x1 — animated SVG arc + interactive split bar)
 * ========================================================================== */
const ENPS_R = 54;
const ENPS_CX = 68;
const ENPS_CY = 66;
const ENPS_ARC = `M ${ENPS_CX - ENPS_R} ${ENPS_CY} A ${ENPS_R} ${ENPS_R} 0 0 1 ${ENPS_CX + ENPS_R} ${ENPS_CY}`;
const ENPS_LEN = Math.PI * ENPS_R;

export function NativeEnpsWidget({
  data,
  index = 0,
  cardWidth,
}: {
  data: MasterHrmsEnpsData;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [selected, setSelected] = useState<number | null>(null);
  const arcProgress = useSharedValue(0);

  const frac = Math.max(0.02, Math.min(1, (data.score + 100) / 200));
  useEffect(() => {
    arcProgress.value = withDelay(
      180 + index * 40,
      withSpring(data.totalReplies > 0 ? frac : 0.04, { damping: 16, stiffness: 65 })
    );
  }, [arcProgress, data.totalReplies, frac, index]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: ENPS_LEN * (1 - arcProgress.value),
  }));

  const goalFrac = Math.max(0, Math.min(1, (data.goal + 100) / 200));
  const goalAngle = Math.PI * (1 - goalFrac);
  const t1 = { x: ENPS_CX + (ENPS_R - 8) * Math.cos(goalAngle), y: ENPS_CY - (ENPS_R - 8) * Math.sin(goalAngle) };
  const t2 = { x: ENPS_CX + (ENPS_R + 8) * Math.cos(goalAngle), y: ENPS_CY - (ENPS_R + 8) * Math.sin(goalAngle) };

  const groups = [
    { key: 'promoters', label: 'Promoters', n: data.promoters, color: c.green, text: c.greenText },
    { key: 'passives', label: 'Passives', n: data.passives, color: c.fillTrack, text: theme.textSecondary },
    { key: 'detractors', label: 'Detractors', n: data.detractors, color: c.red, text: c.red },
  ] as const;
  const g = selected !== null ? groups[selected] : null;
  const total = data.totalReplies;
  const delta = data.score - data.prevScore;

  return (
    <MasterHrmsCard index={index} style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}>
      <MasterHrmsHeader
        symbol="heart"
        tint={c.pink}
        title="eNPS"
        subtitle={`${data.quarterLabel} · ${total}`}
      />

      <View style={styles.enpsGaugeWrap}>
        <ResponsiveSvg height={74} viewBox="0 0 136 74" containerStyle={styles.enpsSvg}>
          <Path d={ENPS_ARC} fill="none" strokeWidth={9.5} strokeLinecap="round" stroke={c.fillTrack} />
          <AnimatedPath
            d={ENPS_ARC}
            fill="none"
            strokeWidth={9.5}
            strokeLinecap="round"
            stroke={data.score < 0 ? c.red : c.green}
            strokeDasharray={`${ENPS_LEN}`}
            animatedProps={arcProps}
            opacity={g ? 0.35 : 1}
          />
          <Line
            x1={t1.x}
            y1={t1.y}
            x2={t2.x}
            y2={t2.y}
            strokeWidth={2}
            strokeLinecap="round"
            stroke={theme.mode === 'dark' ? '#F9FAFB' : '#111827'}
          />
        </ResponsiveSvg>

        <View style={styles.enpsCenter}>
          {g && total > 0 ? (
            <>
              <AppText variant="h2" color={g.text} tabular style={styles.enpsNumber}>
                {Math.round((g.n / total) * 100)}%
              </AppText>
              <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                {g.label} · {g.n}
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="h2" color={theme.textPrimary} tabular style={styles.enpsNumber}>
                {total > 0 && data.score > 0 ? `+${data.score}` : `${data.score}`}
              </AppText>
              <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                {total === 0 ? `goal +${data.goal}` : `${delta >= 0 ? '+' : ''}${delta} vs prev`}
              </AppText>
            </>
          )}
        </View>
      </View>

      <View style={styles.enpsBarRow}>
        {groups.map((item, i) => {
          const flex = total > 0 ? Math.max(item.n, total * 0.1) : 1;
          const pct = total > 0 ? Math.round((item.n / total) * 100) : 0;
          const on = selected === i;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                impactLight();
                setSelected(on ? null : i);
              }}
              style={[styles.enpsSeg, { flex }]}
            >
              <View
                style={[
                  styles.enpsSegBar,
                  {
                    backgroundColor: item.color,
                    opacity: selected === null || on ? 1 : 0.35,
                    height: on ? 8 : 6,
                  },
                ]}
              />
              <AppText
                variant="caption"
                color={on ? item.text : theme.textMuted}
                tabular
                style={[styles.tinyLabel, i === groups.length - 1 && styles.rightText]}
              >
                {pct}%
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 7. ATTRITION TREND (Medium 2x1 — SVG gradient area + All/Voluntary toggle)
 * ========================================================================== */
export function NativeAttritionWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsAttritionData;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [mode, setMode] = useState<'All' | 'Voluntary'>('All');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const series = mode === 'All' ? data.all : data.voluntary;
  const values = series.values.length > 0 ? series.values : [0];
  const months = data.months.length > 0 ? data.months : ['Now'];
  const idx = selectedIdx ?? values.length - 1;
  const val = values[idx] ?? 0;
  const change = Number((val - (values[0] ?? 0)).toFixed(1));
  const above = val > series.target;

  const { linePath, areaPath, targetY, points } = useMemo(() => {
    const W = 320;
    const H = 82;
    const minV = Math.min(...values, series.target);
    const maxV = Math.max(...values, series.target);
    const span = Math.max(2, maxV - minV);
    const padMin = Math.max(0, minV - span * 0.2);
    const padMax = maxV + span * 0.25;
    const toX = (i: number) => (values.length <= 1 ? W / 2 : (i / (values.length - 1)) * W);
    const toY = (v: number) => H - ((v - padMin) / Math.max(0.1, padMax - padMin)) * (H - 20) - 10;
    const pts = values.map((v, i) => ({ x: toX(i), y: toY(v) }));
    const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const area = `${d} L ${W} ${H} L 0 ${H} Z`;
    return { linePath: d, areaPath: area, targetY: toY(series.target), points: pts };
  }, [values, series.target]);

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="chart.line.downtrend"
        tint={c.purple}
        title="Attrition"
        subtitle={`Rolling 12m · ${data.employeeCount} people`}
        extra={
          <View style={[styles.segWrap, { backgroundColor: c.fillSoft }]}>
            {(['All', 'Voluntary'] as const).map((opt) => {
              const on = mode === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => {
                    impactLight();
                    setMode(opt);
                    setSelectedIdx(null);
                  }}
                  style={[styles.segBtn, on && { backgroundColor: theme.bgSurface }]}
                >
                  <AppText
                    variant="caption"
                    color={on ? theme.textPrimary : theme.textMuted}
                    style={styles.tinyBold}
                  >
                    {opt}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        }
      />

      <View style={styles.attritionHeroRow}>
        <AppText variant="h1" color={theme.textPrimary} tabular style={styles.bigMetric}>
          {val.toFixed(1)}%
        </AppText>
        <View
          style={[
            styles.targetBadge,
            { backgroundColor: above ? 'rgba(255,59,48,0.14)' : 'rgba(52,199,89,0.15)' },
          ]}
        >
          <AppText variant="caption" color={above ? c.red : c.greenText} style={styles.tinyBold}>
            {above ? 'Above' : 'Below'} {series.target}%
          </AppText>
        </View>
        <AppText variant="caption" color={theme.textMuted} tabular style={styles.attritionDelta}>
          {selectedIdx === null ? `${change >= 0 ? '+' : ''}${change} pts` : months[idx]}
        </AppText>
      </View>

      <Pressable
        onPress={() => {
          impactLight();
          setSelectedIdx((prev) => (prev === null ? 0 : prev >= values.length - 1 ? null : prev + 2));
        }}
        style={styles.chartWrap}
      >
        <ResponsiveSvg height={82} viewBox="0 0 320 82" preserveAspectRatio="none">
          <Line
            x1={0}
            y1={targetY}
            x2={320}
            y2={targetY}
            stroke={c.fillTrack}
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <Path d={areaPath} fill={c.purple} fillOpacity={0.12} />
          <Path d={linePath} fill="none" stroke={above ? c.red : c.purple} strokeWidth={2.2} />
          {points[idx] ? (
            <Circle
              cx={points[idx].x}
              cy={points[idx].y}
              r={4.2}
              fill={above ? c.red : c.purple}
              stroke={theme.mode === 'dark' ? DarkTheme.bgSurface : LightTheme.bgSurface}
              strokeWidth={2}
            />
          ) : null}
        </ResponsiveSvg>
      </Pressable>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 8. ORG CHART TREE (Large 2x2 — interactive team focus + SVG tree + live stats)
 * ========================================================================== */
export function NativeOrgChartWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsOrgChartData;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [focus, setFocus] = useState<number | null>(null);

  const teams = data.teams.slice(0, 3);
  const teamCount = Math.max(teams.length, 1);
  const W = 320;
  const cxList = teams.map((_, i) => ((i + 0.5) / teamCount) * W);
  const activeTeam = focus !== null && teams[focus] ? teams[focus] : null;
  const stats = activeTeam
    ? {
        people: activeTeam.peopleCount,
        open: activeTeam.openSeatsCount,
        tenure: activeTeam.tenure,
        enps: activeTeam.enps,
      }
    : data.totals;

  const teamColor = (k: 'blue' | 'pink' | 'teal') =>
    k === 'blue' ? c.blue : k === 'pink' ? c.pink : c.teal;

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="person.3.fill"
        tint={c.indigo}
        title={data.orgTitle}
        subtitle="Tap a team to focus"
        extra={
          <View style={[styles.countChip, { backgroundColor: c.fillSoft }]}>
            <AppText
              variant="caption"
              color={activeTeam ? teamColor(activeTeam.colorKey) : theme.textSecondary}
              style={styles.boldText}
            >
              {activeTeam ? activeTeam.name : 'All teams'}
            </AppText>
          </View>
        }
      />

      {teams.length === 0 ? (
        <View style={[styles.emptyBlock, { backgroundColor: c.fillSubtle }]}>
          <AppSymbol name="person.3.fill" size={20} color={c.indigo} />
          <AppText variant="caption" color={theme.textSecondary}>
            Assign employees to departments to view org tree
          </AppText>
        </View>
      ) : (
        <View style={styles.orgBody}>
          {data.head ? (
            <Pressable
              onPress={() => {
                impactLight();
                setFocus(null);
              }}
              style={styles.orgHeadWrap}
            >
              <MasterHrmsAvatar
                name={data.head.name}
                uri={data.head.avatarUrl}
                size={36}
                ringColor={c.indigo}
              />
            </Pressable>
          ) : null}

          <ResponsiveSvg height={28} viewBox={`0 0 ${W} 28`} preserveAspectRatio="none">
            <Path d={`M ${W / 2} 0 V 14`} stroke={c.fillTrack} strokeWidth={1.6} />
            {teamCount > 1 ? (
              <Path
                d={`M ${cxList[0]} 14 H ${cxList[cxList.length - 1]}`}
                stroke={c.fillTrack}
                strokeWidth={1.6}
              />
            ) : null}
            {cxList.map((cx, i) => (
              <Path key={i} d={`M ${cx} 14 V 28`} stroke={c.fillTrack} strokeWidth={1.6} />
            ))}
            {focus !== null && cxList[focus] !== undefined && teams[focus] ? (
              <Path
                d={`M ${W / 2} 0 V 14 H ${cxList[focus]} V 28`}
                stroke={teamColor(teams[focus].colorKey)}
                strokeWidth={2.2}
                fill="none"
              />
            ) : null}
          </ResponsiveSvg>

          <View style={styles.orgTeamsRow}>
            {teams.map((team, ti) => {
              const on = focus === ti;
              const dim = focus !== null && !on;
              const accent = teamColor(team.colorKey);
              return (
                <Pressable
                  key={team.id}
                  onPress={() => {
                    impactLight();
                    setFocus(on ? null : ti);
                  }}
                  style={[
                    styles.orgTeamCol,
                    {
                      opacity: dim ? 0.35 : 1,
                      backgroundColor: on ? c.fillSubtle : 'transparent',
                    },
                  ]}
                >
                  <MasterHrmsAvatar
                    name={team.lead.name}
                    uri={team.lead.avatarUrl}
                    size={30}
                    ringColor={accent}
                  />
                  <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.orgLeadName}>
                    {team.lead.name.split(' ')[0]}
                  </AppText>
                  <AppText variant="caption" color={accent} numberOfLines={1} style={styles.tinyBold}>
                    {team.name} · {team.peopleCount}
                  </AppText>
                  <View style={styles.orgSeatsGrid}>
                    {team.seats.slice(0, 6).map((s) =>
                      s.kind === 'open' ? (
                        <View key={s.id} style={[styles.openSeatCircle, { borderColor: accent }]}>
                          <AppSymbol name="plus" size={10} color={accent} />
                        </View>
                      ) : (
                        <MasterHrmsAvatar
                          key={s.id}
                          name={s.name}
                          uri={s.avatarUrl}
                          size={22}
                          dotColor={s.note === 'leaving' ? c.orange : s.note === 'new' ? c.yellow : undefined}
                        />
                      )
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={[styles.orgStatsRow, { borderTopColor: c.ringBorder }]}>
        <View style={styles.orgStatCell}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            People
          </AppText>
          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
            {stats.people}
          </AppText>
        </View>
        <View style={styles.orgStatCell}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            Open seats
          </AppText>
          <AppText variant="captionSemiBold" color={c.orangeText} tabular>
            {stats.open}
          </AppText>
        </View>
        <View style={styles.orgStatCell}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            Avg tenure
          </AppText>
          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
            {stats.tenure.toFixed(1)} yrs
          </AppText>
        </View>
        <View style={styles.orgStatCell}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            eNPS
          </AppText>
          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
            {stats.enps !== null ? `${stats.enps > 0 ? '+' : ''}${stats.enps}` : '—'}
          </AppText>
        </View>
      </View>
    </MasterHrmsCard>
  );
}

const styles = StyleSheet.create({
  smallCard: {
    minHeight: 196,
    justifyContent: 'space-between',
  },
  bigMetric: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
  },
  boldText: {
    fontWeight: '600',
  },
  tinyLabel: {
    fontSize: 10,
    lineHeight: 13,
  },
  tinyBold: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  rightText: {
    textAlign: 'right',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  whosOutCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  whosOutMeta: {
    flex: 1,
    minWidth: 0,
  },
  whosOutBody: {
    minHeight: 62,
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  emptyMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  overflowBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
  },
  pageDot: {
    height: 5,
    borderRadius: 3,
  },
  payrollGross: {
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '700',
    marginTop: 8,
  },
  payrollSubRow: {
    marginTop: 3,
  },
  exceptionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 8,
  },
  payrollActionSlot: {
    marginTop: 10,
    minHeight: 44,
  },
  approvedRow: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
  },
  approvedBadge: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  undoBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdBtn: {
    minHeight: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  holdFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  countChip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  leaveReqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    minHeight: 40,
  },
  decisionPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  coverHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  coverGrid: {
    flexDirection: 'row',
    gap: 4,
  },
  coverDayBox: {
    flex: 1,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingVertical: 6,
    alignItems: 'center',
    gap: 4,
  },
  coverDayText: {
    fontSize: 9.5,
  },
  coverDotsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 2,
    maxWidth: 32,
  },
  coverDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
  },
  coverCount: {
    fontSize: 10,
    fontWeight: '600',
  },
  emptyBlock: {
    marginTop: 12,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trackLabelsRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  trackDayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10.5,
  },
  trackBarWrap: {
    marginTop: 6,
    height: 12,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 3,
    borderRadius: 2,
    width: '100%',
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    height: 3,
    borderRadius: 2,
  },
  trackDotsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackDotCell: {
    flex: 1,
    alignItems: 'center',
  },
  trackDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  chipsGrid: {
    flexDirection: 'row',
    marginTop: 10,
  },
  chipsCol: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
  },
  taskChip: {
    minWidth: 44,
    minHeight: 44,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rolesList: {
    marginTop: 10,
  },
  roleRow: {
    gap: 6,
    paddingVertical: 8,
  },
  roleTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageCols: {
    flexDirection: 'row',
    gap: 4,
  },
  stageCol: {
    flex: 1,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingVertical: 4,
  },
  stageNum: {
    fontSize: 11,
    fontWeight: '700',
  },
  stageBarBg: {
    width: 18,
    height: 3,
    borderRadius: 2,
    marginTop: 2,
    overflow: 'hidden',
  },
  stageBarFill: {
    height: 3,
    borderRadius: 2,
  },
  daysBadge: {
    width: 34,
    borderRadius: 999,
    paddingVertical: 3,
    alignItems: 'center',
  },
  enpsGaugeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    position: 'relative',
    width: '100%',
  },
  enpsSvg: {
    maxWidth: 140,
  },
  enpsCenter: {
    position: 'absolute',
    bottom: 2,
    alignItems: 'center',
  },
  enpsNumber: {
    fontSize: 22,
    lineHeight: 25,
    fontWeight: '700',
  },
  enpsBarRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 10,
  },
  enpsSeg: {
    minWidth: 0,
  },
  enpsSegBar: {
    borderRadius: 4,
    width: '100%',
  },
  segWrap: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
  },
  segBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  attritionHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  targetBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  attritionDelta: {
    marginLeft: 'auto',
    fontSize: 11,
  },
  chartWrap: {
    marginTop: 6,
    marginHorizontal: -15,
    marginBottom: -15,
  },
  orgBody: {
    marginTop: 10,
  },
  orgHeadWrap: {
    alignItems: 'center',
  },
  orgTeamsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  orgTeamCol: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  orgLeadName: {
    marginTop: 4,
    fontWeight: '600',
    fontSize: 11,
  },
  orgSeatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
    marginTop: 6,
  },
  openSeatCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.4,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orgStatsRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  orgStatCell: {
    flex: 1,
  },
});
