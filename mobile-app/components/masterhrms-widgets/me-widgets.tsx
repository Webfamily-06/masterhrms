import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { impactLight } from '@/utils/haptics';
import {
  formatCompactCurrency,
  MasterHrmsCard,
  MasterHrmsHeader,
  useMasterHrmsColors,
} from './primitives';
import type { MeMasterHrmsWidgetsPayload } from './types';

const AnimatedCircle = createAnimatedSvgComponent(Circle);

function AnimatedRing({
  cx,
  cy,
  r,
  strokeWidth,
  color,
  ratio,
  delay,
}: {
  cx: number;
  cy: number;
  r: number;
  strokeWidth: number;
  color: string;
  ratio: number;
  delay: number;
}) {
  const C = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withSpring(Math.max(0.03, Math.min(0.999, ratio)), { damping: 16, stiffness: 70 })
    );
  }, [delay, progress, ratio]);

  const animProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - progress.value),
  }));

  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill="none" strokeWidth={strokeWidth} stroke={color} strokeOpacity={0.2} />
      <AnimatedCircle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        stroke={color}
        strokeDasharray={`${C}`}
        animatedProps={animProps}
      />
    </G>
  );
}

/* ============================================================================
 * EMPLOYEE ACTIVITY RINGS (Small 1x1 — tap to flip between Today & 7-Day Streak)
 * ========================================================================== */
export function NativeAttendanceRingsWidget({
  data,
  index = 0,
  cardWidth,
}: {
  data: MeMasterHrmsWidgetsPayload['activityRings'];
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [page, setPage] = useState(0);

  const ringColors = [c.red, c.green, c.teal];
  const ringText = [c.red, c.greenText, c.tealText];
  const bigRadii = [32, 23, 14];
  const miniRadii = [8.2, 5.5, 2.8];
  const ringDim = cardWidth && cardWidth < 172 ? 62 : 74;

  return (
    <MasterHrmsCard
      index={index}
      pressable
      onPress={() => {
        impactLight();
        setPage((p) => (p + 1) % 2);
      }}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <MasterHrmsHeader
        symbol="bolt"
        tint={c.red}
        title="Activity"
        subtitle={page === 0 ? `Today · ${data.primaryPct}% shift` : 'Last 7 days'}
      />

      {page === 0 ? (
        <Animated.View key="today" entering={FadeIn.duration(220)} style={styles.ringsRow}>
          <View style={{ width: ringDim, height: ringDim }}>
            <Svg width={ringDim} height={ringDim} viewBox="0 0 80 80" style={styles.rotated}>
              {bigRadii.map((r, i) => (
                <AnimatedRing
                  key={r}
                  cx={40}
                  cy={40}
                  r={r}
                  strokeWidth={7.5}
                  color={ringColors[i]}
                  ratio={data.rings[i].goal > 0 ? data.rings[i].value / data.rings[i].goal : 0}
                  delay={180 + i * 80}
                />
              ))}
            </Svg>
          </View>
          <View style={styles.ringsLegend}>
            {data.rings.map((r, i) => (
              <View key={r.key}>
                <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                  {r.label}
                </AppText>
                <AppText variant="captionSemiBold" color={ringText[i]} tabular style={styles.ringVal}>
                  {r.value}
                  <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                    /{r.goal}
                    {r.unit}
                  </AppText>
                </AppText>
              </View>
            ))}
          </View>
        </Animated.View>
      ) : (
        <Animated.View key="week" entering={FadeIn.duration(220)} style={styles.weekWrap}>
          <View style={styles.streakRow}>
            <AppSymbol name="flame" size={18} color={c.orange} filled />
            <AppText variant="h1" color={theme.textPrimary} tabular style={styles.streakNum}>
              {data.streak}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} style={styles.streakUnit}>
              day{'\n'}streak
            </AppText>
          </View>
          <AppText variant="caption" color={theme.textMuted} numberOfLines={1} style={styles.tinyLabel}>
            {data.brokenLabel ? `${data.brokenLabel} · best ${data.bestStreak}d` : `On track · best ${data.bestStreak}d`}
          </AppText>
          <View style={styles.miniDaysRow}>
            {data.week.map((w, i) => (
              <View key={i} style={styles.miniDayCol}>
                <Svg width={18} height={18} viewBox="0 0 20 20" style={styles.rotated}>
                  {miniRadii.map((r, ri) => (
                    <AnimatedRing
                      key={r}
                      cx={10}
                      cy={10}
                      r={r}
                      strokeWidth={2.2}
                      color={ringColors[ri]}
                      ratio={w.v[ri]}
                      delay={40 * i}
                    />
                  ))}
                </Svg>
                <AppText
                  variant="caption"
                  color={w.broken ? c.red : w.today ? theme.textPrimary : theme.textMuted}
                  style={styles.miniDayText}
                >
                  {w.d}
                </AppText>
              </View>
            ))}
          </View>
        </Animated.View>
      )}

      <View style={styles.dotsRow}>
        {[0, 1].map((i) => (
          <View
            key={i}
            style={[
              styles.pageDot,
              {
                width: i === page ? 14 : 6,
                backgroundColor: i === page ? c.red : c.fillTrack,
              },
            ]}
          />
        ))}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * EMPLOYEE NEXT PAYROLL COUNTDOWN (Small 1x1)
 * ========================================================================== */
export function NativeNextPayrollWidget({
  data,
  index = 1,
  cardWidth,
}: {
  data: MeMasterHrmsWidgetsPayload['nextPayroll'];
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [left, setLeft] = useState(data.cutoffSeconds);

  useEffect(() => {
    setLeft(data.cutoffSeconds);
  }, [data.cutoffSeconds]);

  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const days = Math.floor(left / 86400);
  const hrs = String(Math.floor((left % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((left % 3600) / 60)).padStart(2, '0');
  const secs = String(left % 60).padStart(2, '0');

  return (
    <MasterHrmsCard index={index} style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}>
      <MasterHrmsHeader
        symbol="wallet"
        tint={c.green}
        title="My Payroll"
        subtitle={data.payDateLabel}
      />

      <AppText variant="h2" color={theme.textPrimary} tabular numberOfLines={1} style={styles.payMetric}>
        {data.hasPayslip ? formatCompactCurrency(data.netSalary, data.currency) : 'Scheduled'}
      </AppText>
      <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
        {data.hasPayslip ? `Last net · ${data.periodLabel}` : `Cycle · ${data.periodLabel}`}
      </AppText>

      <View style={[styles.payCountdownPill, { backgroundColor: c.fillSubtle }]}>
        <AppSymbol name="clock" size={12} color={c.greenText} />
        <AppText variant="caption" color={theme.textSecondary} style={styles.flexOne}>
          Payday
        </AppText>
        <AppText variant="caption" color={c.greenText} tabular style={styles.boldText}>
          {days > 0 ? `${days}d ${hrs}h` : `${hrs}:${mins}:${secs}`}
        </AppText>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * HR LIVE WORKFORCE PULSE RINGS (Small 1x1 — 100% real-time HR headcount rings)
 * ========================================================================== */
export function NativeWorkforcePulseWidget({
  presentToday,
  activeEmployees,
  onLeaveToday,
  pendingApprovals,
  index = 6,
  cardWidth,
}: {
  presentToday: number;
  activeEmployees: number;
  onLeaveToday: number;
  pendingApprovals: number;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const denom = Math.max(activeEmployees, 1);
  const onDuty = Math.max(0, activeEmployees - onLeaveToday);
  const presentPct = activeEmployees > 0 ? Math.round((presentToday / activeEmployees) * 100) : 0;

  const rows = [
    { label: 'Present', value: presentToday, suffix: `/${activeEmployees}`, color: c.green, text: c.greenText, ratio: presentToday / denom },
    { label: 'On Duty', value: onDuty, suffix: `/${activeEmployees}`, color: c.blue, text: c.blue, ratio: onDuty / denom },
    {
      label: 'Pending',
      value: pendingApprovals,
      suffix: ' reqs',
      color: c.orange,
      text: c.orangeText,
      ratio: pendingApprovals === 0 ? 1 : Math.max(0.15, 1 - pendingApprovals / Math.max(denom, 10)),
    },
  ];
  const radii = [32, 23, 14];
  const ringDim = cardWidth && cardWidth < 172 ? 62 : 74;

  return (
    <MasterHrmsCard index={index} style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}>
      <MasterHrmsHeader
        symbol="chart.line.uptrend"
        tint={c.blue}
        title="Live Pulse"
        subtitle={`${presentPct}% checked in`}
      />

      <View style={styles.ringsRow}>
        <View style={{ width: ringDim, height: ringDim }}>
          <Svg width={ringDim} height={ringDim} viewBox="0 0 80 80" style={styles.rotated}>
            {radii.map((r, i) => (
              <AnimatedRing
                key={r}
                cx={40}
                cy={40}
                r={r}
                strokeWidth={7.5}
                color={rows[i].color}
                ratio={rows[i].ratio}
                delay={180 + i * 80}
              />
            ))}
          </Svg>
        </View>
        <View style={styles.ringsLegend}>
          {rows.map((r) => (
            <View key={r.label}>
              <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                {r.label}
              </AppText>
              <AppText variant="captionSemiBold" color={r.text} tabular style={styles.ringVal}>
                {r.value}
                <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
                  {r.suffix}
                </AppText>
              </AppText>
            </View>
          ))}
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
  rotated: {
    transform: [{ rotate: '-90deg' }],
  },
  ringsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  bigRingsSvg: {
    width: 74,
    height: 74,
  },
  ringsLegend: {
    flex: 1,
    gap: 4,
  },
  tinyLabel: {
    fontSize: 9.5,
    lineHeight: 12,
  },
  ringVal: {
    fontSize: 13.5,
    lineHeight: 16,
    fontWeight: '700',
  },
  weekWrap: {
    marginTop: 8,
    gap: 4,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  streakNum: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
  },
  streakUnit: {
    fontSize: 10,
    lineHeight: 12,
  },
  miniDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  miniDayCol: {
    alignItems: 'center',
    gap: 2,
  },
  miniDayText: {
    fontSize: 9,
    fontWeight: '600',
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
  payMetric: {
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '700',
    marginTop: 10,
  },
  payCountdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderCurve: 'continuous',
    marginTop: 10,
  },
  flexOne: {
    flex: 1,
  },
  boldText: {
    fontWeight: '600',
  },
});
