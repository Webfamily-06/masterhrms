import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Polyline, Rect, Stop } from 'react-native-svg';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { CallSurfaceTokens, LightTheme, Radius, TalentoStatusColors } from '@/theme/tokens';

export interface TalentoPersonMini {
  id: string;
  name: string;
  role?: string;
  hours?: number;
  amount?: number;
  department?: string;
  avatarUrl?: string | null;
}

export function TalentoAvatar({
  name,
  avatarUrl,
  index,
  size = 34,
  online,
}: {
  name: string;
  avatarUrl?: string | null;
  index?: number;
  size?: number;
  online?: boolean;
}) {
  return (
    <UserAvatar
      name={name}
      avatarUrl={avatarUrl}
      index={index}
      size={size}
      online={online}
    />
  );
}

/**
 * Talento 1:1 color-framed Attendance Status Card (Screens 18–22)
 */
export function TalentoStatusCard({
  title,
  count,
  borderColor,
  people,
  onPress,
}: {
  title: string;
  count: number;
  borderColor: string;
  people: TalentoPersonMini[];
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const visible = people.slice(0, 7);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} (${count})`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.statusCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
        {`${title} (${count})`}
      </AppText>
      <View style={styles.avatarGrid}>
        {visible.length === 0 ? (
          <AppText variant="micro" color={theme.textMuted}>
            None right now
          </AppText>
        ) : (
          visible.map((p, idx) => (
            <TalentoAvatar
              key={p.id || String(idx)}
              name={p.name}
              avatarUrl={p.avatarUrl}
              index={idx + count}
              size={30}
            />
          ))
        )}
      </View>
    </Pressable>
  );
}

/**
 * Talento 1:1 2x2 Sparkline KPI Card (Screen 18)
 */
export function TalentoSparklineCard({
  title,
  deltaLabel,
  subtitle,
  positive,
  symbol,
  points,
}: {
  title: string;
  deltaLabel: string;
  subtitle: string;
  positive: boolean;
  symbol: AppSymbolName;
  points: number[];
}) {
  const theme = useAppTheme();
  const stroke = positive ? TalentoStatusColors.sparkPositive : TalentoStatusColors.sparkNegative;
  const maxVal = Math.max(...points, 1);
  const minVal = Math.min(...points, 0);
  const span = Math.max(1, maxVal - minVal);
  const w = 68;
  const h = 24;
  const poly = points
    .map((val, i) => {
      const x = (i / Math.max(1, points.length - 1)) * w;
      const y = h - ((val - minVal) / span) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <View
      style={[
        styles.sparkCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={styles.sparkTop}>
        <View style={[styles.sparkIconCircle, { backgroundColor: theme.bgSurfaceAlt }]}>
          <AppSymbol name={symbol} size={15} color={theme.textSecondary} weight="medium" />
        </View>
        <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          <Polyline
            points={poly}
            fill="none"
            stroke={stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <AppText variant="micro" color={stroke} tabular>
          {deltaLabel}
        </AppText>
      </View>
      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
        {title}
      </AppText>
      <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
        {subtitle}
      </AppText>
    </View>
  );
}

/**
 * Talento 1:1 Working Hours Horizontal Bar Leaderboard Card (Screen 18)
 */
export function TalentoWorkingHoursCard({
  range,
  onToggleRange,
  rows,
}: {
  range: 'This Week' | 'This Month';
  onToggleRange: () => void;
  rows: { id: string; name: string; hours: number; avatarUrl?: string | null }[];
}) {
  const theme = useAppTheme();
  const maxHours = range === 'This Week' ? 40 : 180;
  const ticks =
    range === 'This Week'
      ? ['34h', '35h', '36h', '37h', '38h', '39h', '40h']
      : ['120h', '140h', '150h', '160h', '170h', '180h'];

  return (
    <View
      style={[
        styles.hoursCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={styles.hoursHeader}>
        <AppText variant="h3" color={theme.textPrimary}>
          Working Hours
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={onToggleRange}
          style={[
            styles.rangePill,
            { backgroundColor: theme.bgCanvas, borderColor: theme.border },
          ]}
        >
          <AppText variant="captionSemiBold" color={theme.textPrimary}>
            {range}
          </AppText>
          <AppSymbol name="chevron.right" size={12} color={theme.textMuted} weight="semibold" />
        </Pressable>
      </View>

      <View style={styles.axisRow}>
        <View style={styles.axisAvatarSpacer} />
        <View style={styles.axisTicks}>
          {ticks.map((t) => (
            <AppText key={t} variant="micro" color={theme.textMuted} tabular>
              {t}
            </AppText>
          ))}
        </View>
      </View>

      <View style={styles.barList}>
        {rows.map((row, idx) => {
          const pct = Math.max(14, Math.min(100, (row.hours / maxHours) * 100));
          return (
            <View key={row.id || String(idx)} style={styles.barRow}>
              <TalentoAvatar name={row.name} avatarUrl={row.avatarUrl} index={idx} size={30} />
              <View style={[styles.barTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${pct}%`,
                      backgroundColor: theme.brandPrimary,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Talento 1:1 Indigo Payroll Balance Hero Card with Geometric Pattern & 3 Pill Actions (Screen 26)
 */
export function TalentoBalanceHeroCard({
  label,
  amountText,
  hidden,
  onToggleHidden,
  actions,
}: {
  label: string;
  amountText: string;
  hidden?: boolean;
  onToggleHidden?: () => void;
  actions: { key: string; label: string; symbol: AppSymbolName; onPress: () => void }[];
}) {
  const [box, setBox] = React.useState({ width: 0, height: 0 });
  return (
    <View
      onLayout={(e) => {
        const w = Math.ceil(e.nativeEvent.layout.width);
        const h = Math.ceil(e.nativeEvent.layout.height);
        if (w > 0 && h > 0) {
          setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }
      }}
      style={styles.heroCard}
    >
      {box.width > 0 && box.height > 0 ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width={box.width}
            height={box.height}
            viewBox="0 0 360 176"
            preserveAspectRatio="none"
          >
            <Defs>
              <LinearGradient id="talentoHeroGrad" x1="0" y1="0" x2="360" y2="176" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#141519" />
                <Stop offset="100%" stopColor="#262934" />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={360} height={176} fill="url(#talentoHeroGrad)" />
            {/* Subtle monochrome geometric facets matching HR Reference UI dark card */}
            <Polygon points="210,12 275,48 210,84 145,48" fill={CallSurfaceTokens.onDark} fillOpacity={0.05} />
            <Polygon points="275,48 275,124 210,160 210,84" fill={CallSurfaceTokens.onDark} fillOpacity={0.035} />
            <Polygon points="60,82 120,115 60,150 0,115" fill={CallSurfaceTokens.onDark} fillOpacity={0.035} />
          </Svg>
        </View>
      ) : null}

      <View style={styles.heroCardInner}>

      <View style={styles.heroTopRow}>
        <View style={styles.heroLabelRow}>
          <AppText variant="caption" color="rgba(255,255,255,0.85)">
            {label}
          </AppText>
          {onToggleHidden ? (
            <Pressable hitSlop={10} onPress={onToggleHidden}>
              <AppSymbol
                name={hidden ? 'eye.slash' : 'eye'}
                size={15}
                color="rgba(255,255,255,0.9)"
                weight="medium"
              />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.cardMarks}>
          <View style={[styles.cardDot, { backgroundColor: '#EB001B' }]} />
          <View style={[styles.cardDot, { backgroundColor: '#F79E1B', marginLeft: -6 }]} />
        </View>
      </View>

      <AppText variant="display" color={CallSurfaceTokens.onDark} tabular style={styles.heroAmount}>
        {hidden ? '₹ ••,••,•••' : amountText}
      </AppText>

      <View style={styles.heroActionsRow}>
        {actions.map((act) => (
          <Pressable
            key={act.key}
            accessibilityRole="button"
            onPress={act.onPress}
            style={({ pressed }) => [styles.heroActionPill, { opacity: pressed ? 0.85 : 1 }]}
          >
            <AppSymbol name={act.symbol} size={14} color="#212121" weight="semibold" />
            <AppText variant="captionSemiBold" color="#212121" numberOfLines={1}>
              {act.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  statusCard: {
    width: '48.4%',
    minWidth: 0,
    minHeight: 112,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.4,
    padding: 12,
    gap: 10,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  sparkCard: {
    width: '48.4%',
    minWidth: 0,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 6,
  },
  sparkTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 4,
  },
  sparkIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoursCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  hoursHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  axisAvatarSpacer: {
    width: 30,
  },
  axisTicks: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barList: {
    gap: 12,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  barTrack: {
    flex: 1,
    height: 7,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  heroCard: {
    width: '100%',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#141519',
  },
  heroCardInner: {
    width: '100%',
    padding: 18,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardMarks: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  heroAmount: {
    fontSize: 32,
    lineHeight: 38,
  },
  heroActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  heroActionPill: {
    flex: 1,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: LightTheme.bgSurface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
});
