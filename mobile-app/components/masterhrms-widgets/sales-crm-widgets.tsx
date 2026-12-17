import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ResponsiveSvg } from '@/components/ui/responsive-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import {
  formatCompactCurrency,
  MasterHrmsAvatar,
  MasterHrmsCard,
  MasterHrmsHeader,
  useMasterHrmsColors,
} from './primitives';
import type {
  MasterHrmsClosingDealItem,
  MasterHrmsForecastData,
  MasterHrmsQuotaPeriod,
  MasterHrmsRepItem,
  MasterHrmsSalesPipelineData,
  MasterHrmsWinRateSegment,
} from './types';

const AnimatedCircle = createAnimatedSvgComponent(Circle);

/* ============================================================================
 * 1. QUOTA ATTAINMENT (Small 1x1 — tap to page Quarter / Month / FY)
 * ========================================================================== */
export function NativeQuotaAttainmentWidget({
  periods,
  currency = 'INR',
  index = 0,
  cardWidth,
}: {
  periods: MasterHrmsQuotaPeriod[];
  currency?: string;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [page, setPage] = useState(0);

  const safePeriods =
    periods.length > 0
      ? periods
      : [{ key: 'quarter' as const, label: 'Quarter', subtitle: 'Current quarter', closed: 0, target: 100000, pace: 0.5 }];
  const idx = page % safePeriods.length;
  const p = safePeriods[idx];
  const attained = p.target > 0 ? p.closed / p.target : 0;
  const gap = Math.round((attained - p.pace) * 100);
  const ahead = gap >= 0;
  const accent = ahead ? c.green : c.orange;

  const size = cardWidth && cardWidth < 172 ? 64 : 74;
  const R = 30;
  const C = 2 * Math.PI * R;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      140 + index * 40,
      withSpring(Math.max(0.03, Math.min(1, attained)), { damping: 16, stiffness: 65 })
    );
  }, [attained, index, progress]);

  const circleProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - progress.value),
  }));

  return (
    <MasterHrmsCard
      index={index}
      pressable
      onPress={() => {
        impactLight();
        setPage((n) => (n + 1) % safePeriods.length);
      }}
      style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}
    >
      <MasterHrmsHeader symbol="target" tint={c.green} title="Quota" subtitle={p.subtitle} />

      <View style={styles.quotaRow}>
        <View style={{ width: size, height: size, position: 'relative' }}>
          <Svg width={size} height={size} viewBox="0 0 74 74" style={styles.rotated}>
            <Circle cx={37} cy={37} r={R} fill="none" stroke={c.fillTrack} strokeWidth={7.5} />
            <AnimatedCircle
              cx={37}
              cy={37}
              r={R}
              fill="none"
              stroke={accent}
              strokeWidth={7.5}
              strokeLinecap="round"
              strokeDasharray={`${C}`}
              animatedProps={circleProps}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <AppText variant="label" color={theme.textPrimary} tabular style={styles.boldText}>
              {Math.round(attained * 100)}%
            </AppText>
          </View>
        </View>

        <View style={styles.flexOne}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            Closed
          </AppText>
          <AppText variant="label" color={theme.textPrimary} tabular numberOfLines={1} style={styles.boldText}>
            {formatCompactCurrency(p.closed, currency)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted} style={[styles.tinyLabel, { marginTop: 4 }]}>
            Target
          </AppText>
          <AppText variant="caption" color={theme.textSecondary} tabular numberOfLines={1}>
            {formatCompactCurrency(p.target, currency)}
          </AppText>
        </View>
      </View>

      <View style={styles.quotaFoot}>
        <View
          style={[
            styles.pillTag,
            { backgroundColor: ahead ? 'rgba(52,199,89,0.15)' : 'rgba(255,149,0,0.15)' },
          ]}
        >
          <AppText variant="caption" color={ahead ? c.greenText : c.orangeText} tabular style={styles.tinyBold}>
            {gap >= 0 ? `+${gap}` : gap} pts {ahead ? 'ahead' : 'behind'}
          </AppText>
        </View>
        <View style={styles.dotsInline}>
          {safePeriods.map((x, i) => (
            <View
              key={x.key}
              style={[
                styles.dotMini,
                { width: i === idx ? 10 : 5, backgroundColor: i === idx ? c.green : c.fillTrack },
              ]}
            />
          ))}
        </View>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 2. WIN RATE WAFFLE (Small 1x1 — All / SMB / Ent segment switcher)
 * ========================================================================== */
export function NativeWinRateWidget({
  subtitle,
  segments,
  index = 1,
  cardWidth,
}: {
  subtitle: string;
  segments: Record<'All' | 'SMB' | 'Ent', MasterHrmsWinRateSegment>;
  index?: number;
  cardWidth?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [seg, setSeg] = useState<'All' | 'SMB' | 'Ent'>('All');

  const s = segments[seg] || { won: 0, total: 0, deltaPts: 0 };
  const rate = s.total > 0 ? s.won / s.total : 0;
  const filled = Math.round(rate * 40);
  const up = s.deltaPts >= 0;

  return (
    <MasterHrmsCard index={index} style={[styles.smallCard, cardWidth ? { width: cardWidth } : null]}>
      <MasterHrmsHeader symbol="trophy" tint={c.green} title="Win Rate" subtitle={subtitle} />

      <View style={styles.winHero}>
        <AppText variant="h2" color={theme.textPrimary} tabular style={styles.bigNum}>
          {Math.round(rate * 100)}%
        </AppText>
        <AppText variant="caption" color={up ? c.greenText : c.red} tabular style={styles.tinyBold}>
          {up ? '▲' : '▼'} {Math.abs(s.deltaPts)} pts
        </AppText>
      </View>

      <View style={styles.waffleGrid}>
        {Array.from({ length: 40 }, (_, i) => (
          <View
            key={i}
            style={[
              styles.waffleDot,
              { backgroundColor: i < filled ? c.green : c.fillTrack },
            ]}
          />
        ))}
      </View>

      <View style={styles.segRow3}>
        {(['All', 'SMB', 'Ent'] as const).map((k) => {
          const active = seg === k;
          return (
            <Pressable
              key={k}
              onPress={() => {
                impactLight();
                setSeg(k);
              }}
              style={[styles.segPill, active && { backgroundColor: c.fillSoft }]}
            >
              <AppText
                variant="caption"
                color={active ? theme.textPrimary : theme.textMuted}
                style={styles.tinyBold}
              >
                {k}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 3. PIPELINE FUNNEL (Medium 2x1 — 5 stages + Q/Prev switcher)
 * ========================================================================== */
export function NativePipelineFunnelWidget({
  data,
  index = 2,
}: {
  data: MasterHrmsSalesPipelineData;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [period, setPeriod] = useState<'cur' | 'prev'>('cur');

  const counts = period === 'cur' ? data.current : data.previous;
  const maxVal = Math.max(1, data.current[0], data.previous[0]);
  const overall = counts[0] > 0 ? (counts[counts.length - 1] / counts[0]) * 100 : 0;
  const W = 320;
  const H = 64;
  const BAR = 26;
  const cx = (i: number) => BAR / 2 + (i * (W - BAR)) / (data.stages.length - 1);
  const barH = (v: number) => 16 + (H - 16) * Math.sqrt(Math.max(0, v) / maxVal);
  const heights = counts.map((v) => barH(v));

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="chart.bar.fill"
        tint={c.blue}
        title="Pipeline Funnel"
        subtitle={`Lead to won ${overall.toFixed(1)}%`}
        extra={
          <View style={[styles.segWrap, { backgroundColor: c.fillSoft }]}>
            {[
              { id: 'prev' as const, label: data.prevLabel },
              { id: 'cur' as const, label: data.currentLabel },
            ].map((opt) => (
              <Pressable
                key={opt.id}
                onPress={() => {
                  impactLight();
                  setPeriod(opt.id);
                }}
                style={[styles.segBtn, period === opt.id && { backgroundColor: theme.bgSurface }]}
              >
                <AppText
                  variant="caption"
                  color={period === opt.id ? theme.textPrimary : theme.textMuted}
                  style={styles.tinyBold}
                >
                  {opt.label}
                </AppText>
              </Pressable>
            ))}
          </View>
        }
      />

      <View style={styles.funnelSvgWrap}>
        <ResponsiveSvg height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          {counts.slice(1).map((_, i) => {
            const x0 = cx(i) + BAR / 2;
            const x1 = cx(i + 1) - BAR / 2;
            const h0 = heights[i];
            const h1 = heights[i + 1];
            const d = `M${x0} ${(H - h0) / 2} L${x1} ${(H - h1) / 2} L${x1} ${(H + h1) / 2} L${x0} ${(H + h0) / 2} Z`;
            return <Path key={i} d={d} fill={c.blue} fillOpacity={0.14} />;
          })}
          {heights.map((h, i) => {
            const won = i === data.stages.length - 1;
            return (
              <Rect
                key={data.stages[i]}
                x={cx(i) - BAR / 2}
                y={(H - h) / 2}
                width={BAR}
                height={h}
                rx={6}
                fill={won ? c.green : c.blue}
                fillOpacity={won ? 1 : 1 - i * 0.14}
              />
            );
          })}
        </ResponsiveSvg>
      </View>

      <View style={styles.funnelLabelsRow}>
        {data.stages.map((s, i) => (
          <View key={s} style={styles.funnelStageCell}>
            <AppText
              variant="caption"
              color={i === data.stages.length - 1 ? c.greenText : theme.textPrimary}
              tabular
              style={styles.boldText}
            >
              {counts[i]}
            </AppText>
            <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel} numberOfLines={1}>
              {s}
            </AppText>
          </View>
        ))}
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 4. CLOSING DEALS (Medium 2x1 — sort by Date / Value)
 * ========================================================================== */
export function NativeClosingDealsWidget({
  monthLabel,
  deals,
  currency = 'INR',
  index = 3,
}: {
  monthLabel: string;
  deals: MasterHrmsClosingDealItem[];
  currency?: string;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [sort, setSort] = useState<'Date' | 'Value'>('Date');

  const rows = useMemo(
    () =>
      [...deals]
        .sort((a, b) => (sort === 'Date' ? a.closeDays - b.closeDays : b.amount - a.amount))
        .slice(0, 3),
    [deals, sort]
  );
  const weighted = deals.reduce((s, d) => s + d.amount * d.prob, 0);

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="briefcase"
        tint={c.purple}
        title={monthLabel}
        subtitle={`${deals.length} open · ${formatCompactCurrency(weighted, currency)} wtd`}
        extra={
          <View style={[styles.segWrap, { backgroundColor: c.fillSoft }]}>
            {(['Date', 'Value'] as const).map((opt) => (
              <Pressable
                key={opt}
                onPress={() => {
                  impactLight();
                  setSort(opt);
                }}
                style={[styles.segBtn, sort === opt && { backgroundColor: theme.bgSurface }]}
              >
                <AppText
                  variant="caption"
                  color={sort === opt ? theme.textPrimary : theme.textMuted}
                  style={styles.tinyBold}
                >
                  {opt}
                </AppText>
              </Pressable>
            ))}
          </View>
        }
      />

      {rows.length === 0 ? (
        <View style={[styles.emptyBlock, { backgroundColor: c.fillSubtle }]}>
          <AppSymbol name="briefcase" size={18} color={c.purple} />
          <AppText variant="caption" color={theme.textSecondary}>
            No open deals closing soon
          </AppText>
        </View>
      ) : (
        <View style={styles.listStack}>
          {rows.map((d, i) => (
            <View
              key={d.id}
              style={[
                styles.dealRow,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.ringBorder },
              ]}
            >
              <MasterHrmsAvatar name={d.owner} uri={d.ownerAvatarUrl} size={28} />
              <View style={styles.flexOne}>
                <AppText variant="caption" color={theme.textPrimary} numberOfLines={1} style={styles.boldText}>
                  {d.company}
                </AppText>
                <AppText variant="caption" color={theme.textMuted} numberOfLines={1} style={styles.tinyLabel}>
                  {d.owner} · {d.stage} · {Math.round(d.prob * 100)}%
                </AppText>
              </View>
              <View style={styles.rightAlign}>
                <AppText variant="caption" color={theme.textPrimary} tabular style={styles.boldText}>
                  {formatCompactCurrency(d.amount, currency)}
                </AppText>
                <AppText
                  variant="caption"
                  color={d.slipped ? c.red : theme.textMuted}
                  tabular
                  style={styles.tinyLabel}
                >
                  {d.slipped ? 'Overdue' : d.closeDateLabel}
                </AppText>
              </View>
            </View>
          ))}
        </View>
      )}
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 5. QUARTER FORECAST (Medium 2x1 — closed + commit/best band)
 * ========================================================================== */
export function NativeForecastWidget({
  data,
  currency = 'INR',
  index = 4,
}: {
  data: MasterHrmsForecastData;
  currency?: string;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const weeks = Math.max(1, data.totalWeeks);
  const now = Math.min(weeks, Math.max(0, data.nowWeek));
  const maxVal = Math.max(1, data.quota * 1.12, data.bestEnd * 1.08, ...data.closed, ...data.best);

  const W = 320;
  const H = 76;
  const x = (i: number) => 4 + (i / weeks) * (W - 8);
  const y = (v: number) => 6 + 62 * (1 - Math.max(0, v) / maxVal);
  const line = (vals: number[], from = 0) =>
    vals
      .slice(from)
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + from).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(' ');

  const closedLine = line(data.closed);
  const closedArea = `${closedLine} L${x(now)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const band =
    line(data.best, now) +
    ' ' +
    data.commit
      .slice(now)
      .map((_, i) => `L${x(weeks - i).toFixed(1)} ${y(data.commit[weeks - i] ?? 0).toFixed(1)}`)
      .join(' ') +
    ' Z';
  const gap = data.commitEnd - data.quota;

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="chart.line.uptrend"
        tint={c.blue}
        title={data.quarterLabel}
        subtitle={`Week ${now} of ${weeks} · live pipeline`}
      />

      <View style={styles.forecastHero}>
        <AppText variant="h2" color={theme.textPrimary} tabular style={styles.bigNum}>
          {formatCompactCurrency(data.commitEnd, currency)}
        </AppText>
        <View style={styles.flexOne}>
          <AppText variant="caption" color={theme.textMuted} style={styles.tinyLabel}>
            Commit · end of quarter
          </AppText>
          <AppText variant="caption" color={gap >= 0 ? c.greenText : c.orangeText} tabular style={styles.tinyBold}>
            {gap >= 0 ? '+' : '−'}
            {formatCompactCurrency(Math.abs(gap), currency)} vs quota
          </AppText>
        </View>
        <View style={styles.rightAlign}>
          <AppText variant="caption" color={theme.textMuted} tabular style={styles.tinyLabel}>
            Best {formatCompactCurrency(data.bestEnd, currency)}
          </AppText>
          <AppText variant="caption" color={theme.textMuted} tabular style={styles.tinyLabel}>
            Quota {formatCompactCurrency(data.quota, currency)}
          </AppText>
        </View>
      </View>

      <View style={styles.forecastSvg}>
        <ResponsiveSvg height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="mh-fc-grad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={c.blue} stopOpacity="0.32" />
              <Stop offset="100%" stopColor={c.blue} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Line x1={0} x2={W} y1={y(data.quota)} y2={y(data.quota)} stroke={c.fillTrack} strokeDasharray="4 3" strokeWidth={1.2} />
          <Path d={closedArea} fill="url(#mh-fc-grad)" />
          <Path d={band} fill={c.blue} fillOpacity={0.16} />
          <Path d={closedLine} fill="none" stroke={c.blue} strokeWidth={2.2} />
          <Path d={line(data.commit, now)} fill="none" stroke={c.blue} strokeWidth={1.8} strokeDasharray="4 3" />
          <Circle
            cx={x(now)}
            cy={y(data.closed[now] ?? 0)}
            r={4}
            fill={c.blue}
            stroke={theme.mode === 'dark' ? DarkTheme.bgSurface : LightTheme.bgSurface}
            strokeWidth={2}
          />
        </ResponsiveSvg>
      </View>
    </MasterHrmsCard>
  );
}

/* ============================================================================
 * 6. REP LEADERBOARD PODIUM (Medium 2x1 — Revenue / Deals toggle)
 * ========================================================================== */
export function NativeRepLeaderboardWidget({
  subtitle,
  reps,
  currency = 'INR',
  index = 5,
}: {
  subtitle: string;
  reps: MasterHrmsRepItem[];
  currency?: string;
  index?: number;
}) {
  const theme = useAppTheme();
  const c = useMasterHrmsColors();
  const [metric, setMetric] = useState<'Revenue' | 'Deals'>('Revenue');

  const ranked = useMemo(
    () => [...reps].sort((a, b) => (metric === 'Revenue' ? b.revenue - a.revenue : b.deals - a.deals)),
    [metric, reps]
  );

  const slots = [
    { rank: 1, height: 32, bg: c.fillSoft, numColor: theme.textSecondary },
    { rank: 0, height: 46, bg: 'rgba(255,204,0,0.22)', numColor: c.orangeText },
    { rank: 2, height: 24, bg: 'rgba(255,149,0,0.16)', numColor: c.orangeText },
  ];

  return (
    <MasterHrmsCard index={index}>
      <MasterHrmsHeader
        symbol="trophy"
        tint={c.yellow}
        title="Leaderboard"
        subtitle={subtitle}
        extra={
          <View style={[styles.segWrap, { backgroundColor: c.fillSoft }]}>
            {(['Revenue', 'Deals'] as const).map((opt) => (
              <Pressable
                key={opt}
                onPress={() => {
                  impactLight();
                  setMetric(opt);
                }}
                style={[styles.segBtn, metric === opt && { backgroundColor: theme.bgSurface }]}
              >
                <AppText
                  variant="caption"
                  color={metric === opt ? theme.textPrimary : theme.textMuted}
                  style={styles.tinyBold}
                >
                  {opt}
                </AppText>
              </Pressable>
            ))}
          </View>
        }
      />

      {ranked.length === 0 ? (
        <View style={[styles.emptyBlock, { backgroundColor: c.fillSubtle }]}>
          <AppSymbol name="trophy" size={18} color={c.orange} />
          <AppText variant="caption" color={theme.textSecondary}>
            No closed deals ranked yet
          </AppText>
        </View>
      ) : (
        <Animated.View key={metric} entering={FadeIn.duration(220)} style={styles.podiumRow}>
          {slots.map((s) => {
            const r = ranked[s.rank];
            if (!r) return <View key={s.rank} style={styles.flexOne} />;
            return (
              <View key={s.rank} style={styles.podiumSlot}>
                <MasterHrmsAvatar name={r.name} uri={r.avatarUrl} size={s.rank === 0 ? 34 : 28} />
                <AppText variant="caption" color={theme.textSecondary} numberOfLines={1} style={styles.tinyLabel}>
                  {r.name.split(' ')[0]}
                </AppText>
                <AppText variant="caption" color={theme.textPrimary} tabular style={styles.tinyBold}>
                  {metric === 'Revenue' ? formatCompactCurrency(r.revenue, currency) : `${r.deals}d`}
                </AppText>
                <View style={[styles.podiumBlock, { height: s.height, backgroundColor: s.bg }]}>
                  <AppText variant="label" color={s.numColor} style={styles.boldText}>
                    {s.rank + 1}
                  </AppText>
                </View>
              </View>
            );
          })}
        </Animated.View>
      )}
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
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  boldText: {
    fontWeight: '700',
  },
  tinyLabel: {
    fontSize: 10,
    lineHeight: 13,
  },
  tinyBold: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  bigNum: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
  },
  quotaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  quotaFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  pillTag: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dotsInline: {
    flexDirection: 'row',
    gap: 3,
  },
  dotMini: {
    height: 5,
    borderRadius: 3,
  },
  winHero: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 8,
  },
  waffleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 10,
  },
  waffleDot: {
    width: '8.4%',
    aspectRatio: 1,
    borderRadius: 999,
  },
  segRow3: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 10,
  },
  segPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 3,
    borderRadius: 999,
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
  funnelSvgWrap: {
    marginTop: 12,
  },
  funnelLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  funnelStageCell: {
    alignItems: 'center',
    flex: 1,
  },
  listStack: {
    marginTop: 10,
  },
  dealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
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
  forecastHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  forecastSvg: {
    marginTop: 8,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 14,
  },
  podiumSlot: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  podiumBlock: {
    width: '100%',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
