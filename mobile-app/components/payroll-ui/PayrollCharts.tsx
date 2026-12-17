import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  type ColorValue,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Color } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  Pattern,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import {
  IOS26_MOTION,
  MotionPresence,
  RollingNumber,
} from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius, Spacing, type StringThemePalette } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { formatCompactCurrency, formatCurrency, formatSignedDelta } from './CurrencyFormat';
import { resolveHatchedToneColor, type HatchedBarTone } from './HatchedBar';
import { PaydeskStatusPill, type PaydeskStatusTone } from './PaydeskPrimitives';

const AnimatedRect = createAnimatedSvgComponent(Rect);
const AnimatedPath = createAnimatedSvgComponent(Path);
const AnimatedCircle = createAnimatedSvgComponent(Circle);

/**
 * On React Native Web, react-native-svg forwards `onPress` responder handlers to DOM `<g>`,
 * triggering React's `Unknown event handler property onStartShouldSetResponder` error.
 * Using `onClick` on web and `onPress` on native keeps charts interactive with zero warnings.
 */
function svgTapProps(handler: () => void): Record<string, unknown> {
  return Platform.OS === 'web' ? { onClick: handler } : { onPress: handler };
}

function useSafeSvgId(prefix: string): string {
  const raw = useId();
  return useMemo(() => `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`, [prefix, raw]);
}

function useChartEntranceStyle() {
  const reducedMotion = useReducedMotion() ?? false;
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(reducedMotion ? 0 : 10);

  useEffect(() => {
    if (reducedMotion) {
      translateY.set(0);
      opacity.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    opacity.set(
      withTiming(1, {
        duration: IOS26_MOTION.enterDuration,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      })
    );
    translateY.set(withSpring(0, IOS26_MOTION.revealSpring));
  }, [opacity, reducedMotion, translateY]);

  return useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));
}

interface AnimatedWaterfallBarProps {
  index: number;
  barX: number;
  yTop: number;
  barW: number;
  barH: number;
  fill: string;
  hatchId: string;
  isSelected: boolean;
  growDown: boolean;
  reducedMotion: boolean;
}

function AnimatedWaterfallBar({
  index,
  barX,
  yTop,
  barW,
  barH,
  fill,
  hatchId,
  isSelected,
  growDown,
  reducedMotion,
}: AnimatedWaterfallBarProps) {
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      fade.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    fade.set(1);
    const delayMs = Math.min(index, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs;
    progress.set(withDelay(delayMs, withSpring(1, IOS26_MOTION.revealSpring)));
  }, [barH, fade, index, progress, reducedMotion, yTop]);

  const targetOpacity = isSelected ? 1 : 0.84;

  const animatedFillProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    const h = Math.max(2, barH * p);
    const y = growDown ? yTop : yTop + (barH - h);
    return {
      y,
      height: h,
      fillOpacity: targetOpacity * fade.get(),
    };
  });

  const animatedHatchProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    const h = Math.max(2, barH * p);
    const y = growDown ? yTop : yTop + (barH - h);
    return {
      y,
      height: h,
      fillOpacity: fade.get(),
    };
  });

  return (
    <>
      <AnimatedRect
        x={barX}
        y={yTop}
        width={barW}
        height={barH}
        rx={6}
        ry={6}
        fill={fill}
        animatedProps={animatedFillProps}
      />
      <AnimatedRect
        x={barX}
        y={yTop}
        width={barW}
        height={barH}
        rx={6}
        ry={6}
        fill={`url(#${hatchId})`}
        animatedProps={animatedHatchProps}
      />
    </>
  );
}

interface AnimatedStackedBarSegmentProps {
  monthIndex: number;
  segIndex: number;
  barX: number;
  yTop: number;
  barW: number;
  segH: number;
  rx: number;
  fill: string;
  hatchId: string;
  isSelected: boolean;
  reducedMotion: boolean;
}

function AnimatedStackedBarSegment({
  monthIndex,
  segIndex,
  barX,
  yTop,
  barW,
  segH,
  rx,
  fill,
  hatchId,
  isSelected,
  reducedMotion,
}: AnimatedStackedBarSegmentProps) {
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      fade.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    fade.set(1);
    const delayMs =
      Math.min(monthIndex, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs +
      segIndex * 24;
    progress.set(withDelay(delayMs, withSpring(1, IOS26_MOTION.revealSpring)));
  }, [fade, monthIndex, progress, reducedMotion, segH, segIndex, yTop]);

  const targetOpacity = isSelected ? 1 : 0.82;

  const animatedFillProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    const h = Math.max(1, segH * p);
    return {
      y: yTop + (segH - h),
      height: h,
      fillOpacity: targetOpacity * fade.get(),
    };
  });

  const animatedHatchProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    const h = Math.max(1, segH * p);
    return {
      y: yTop + (segH - h),
      height: h,
      fillOpacity: fade.get(),
    };
  });

  return (
    <G>
      <AnimatedRect
        x={barX}
        y={yTop}
        width={barW}
        height={segH}
        rx={rx}
        ry={rx}
        fill={fill}
        animatedProps={animatedFillProps}
      />
      <AnimatedRect
        x={barX}
        y={yTop}
        width={barW}
        height={segH}
        rx={rx}
        ry={rx}
        fill={`url(#${hatchId})`}
        animatedProps={animatedHatchProps}
      />
    </G>
  );
}

interface AnimatedCutoffRailBarProps {
  index: number;
  xStart: number;
  barY: number;
  targetWidth: number;
  barH: number;
  color: string;
  hatchId: string;
  isSelected: boolean;
  bgSurface: string;
  reducedMotion: boolean;
}

function AnimatedCutoffRailBar({
  index,
  xStart,
  barY,
  targetWidth,
  barH,
  color,
  hatchId,
  isSelected,
  bgSurface,
  reducedMotion,
}: AnimatedCutoffRailBarProps) {
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      fade.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    fade.set(1);
    const delayMs = Math.min(index, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs;
    progress.set(withDelay(delayMs, withSpring(1, IOS26_MOTION.revealSpring)));
  }, [fade, index, progress, reducedMotion, targetWidth]);

  const targetOpacity = isSelected ? 0.95 : 0.78;

  const animatedFillProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    return {
      width: Math.max(4, targetWidth * p),
      fillOpacity: targetOpacity * fade.get(),
    };
  });

  const animatedHatchProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    return {
      width: Math.max(4, targetWidth * p),
      fillOpacity: fade.get(),
    };
  });

  const animatedDotProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, progress.get()));
    return {
      cx: xStart + Math.max(4, targetWidth * p),
      opacity: fade.get(),
    };
  });

  return (
    <>
      <AnimatedRect
        x={xStart}
        y={barY}
        width={targetWidth}
        height={barH}
        rx={6}
        ry={6}
        fill={color}
        animatedProps={animatedFillProps}
      />
      <AnimatedRect
        x={xStart}
        y={barY}
        width={targetWidth}
        height={barH}
        rx={6}
        ry={6}
        fill={`url(#${hatchId})`}
        animatedProps={animatedHatchProps}
      />
      <AnimatedCircle
        cx={xStart + targetWidth}
        cy={barY + barH / 2}
        r={4}
        fill={bgSurface}
        stroke={color}
        strokeWidth={2}
        animatedProps={animatedDotProps}
      />
    </>
  );
}

interface AnimatedHeatmapCellProps {
  staggerIndex: number;
  label: string;
  bg: ColorValue;
  fg: ColorValue;
  highlightColor: ColorValue;
  borderColor: ColorValue;
  isSelected: boolean;
  accessibilityLabel: string;
  reducedMotion: boolean;
  onPress: () => void;
}

function AnimatedHeatmapCell({
  staggerIndex,
  label,
  bg,
  fg,
  highlightColor,
  borderColor,
  isSelected,
  accessibilityLabel,
  reducedMotion,
  onPress,
}: AnimatedHeatmapCellProps) {
  const reveal = useSharedValue(reducedMotion ? 0 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      reveal.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    const delayMs = Math.min(staggerIndex, 12) * 28;
    reveal.set(withDelay(delayMs, withSpring(1, IOS26_MOTION.revealSpring)));
  }, [reducedMotion, reveal, staggerIndex]);

  const animStyle = useAnimatedStyle(() => {
    const r = reveal.get();
    if (reducedMotion) {
      return { opacity: r };
    }
    return {
      opacity: 0.08 + r * 0.92,
      transform: [{ scale: (0.78 + r * 0.22) * pressScale.get() }],
    };
  });

  return (
    <Animated.View style={animStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => {
          if (!reducedMotion) {
            pressScale.set(withTiming(0.92, { duration: 80, easing: Easing.out(Easing.cubic) }));
          }
        }}
        onPressOut={() => {
          if (!reducedMotion) {
            pressScale.set(withSpring(1, IOS26_MOTION.pressSpring));
          }
        }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.heatmapCell,
          {
            backgroundColor: pressed ? highlightColor : bg,
            borderColor,
            borderWidth: isSelected ? 1.5 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        <AppText
          variant="micro"
          color={fg}
          tabular
          numberOfLines={1}
          style={styles.heatmapCellLabel}
        >
          {label}
        </AppText>
      </Pressable>
    </Animated.View>
  );
}

interface AnimatedSankeyRibbonProps {
  index: number;
  d: string;
  approxLength: number;
  strokeW: number;
  color: string;
  isSelected: boolean;
  reducedMotion: boolean;
  onTap: () => void;
}

function AnimatedSankeyRibbon({
  index,
  d,
  approxLength,
  strokeW,
  color,
  isSelected,
  reducedMotion,
  onTap,
}: AnimatedSankeyRibbonProps) {
  const drawProgress = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);

  useEffect(() => {
    if (reducedMotion) {
      drawProgress.set(1);
      fade.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    fade.set(1);
    const delayMs = Math.min(index, IOS26_MOTION.maxStaggerIndex) * 45;
    drawProgress.set(
      withDelay(
        delayMs,
        withTiming(1, {
          duration: 520,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        })
      )
    );
  }, [d, drawProgress, fade, index, reducedMotion]);

  const wideOpacity = isSelected ? 0.42 : 0.22;
  const spineOpacity = isSelected ? 0.95 : 0.6;

  const animatedWideProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, drawProgress.get()));
    return {
      strokeDashoffset: approxLength * (1 - p),
      strokeOpacity: wideOpacity * fade.get(),
    };
  });

  const animatedSpineProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1, drawProgress.get()));
    return {
      strokeDashoffset: approxLength * (1 - p),
      strokeOpacity: spineOpacity * fade.get(),
    };
  });

  return (
    <G {...svgTapProps(onTap)}>
      <AnimatedPath
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={strokeW}
        strokeLinecap="round"
        strokeDasharray={[approxLength, approxLength]}
        strokeDashoffset={reducedMotion ? 0 : approxLength}
        animatedProps={animatedWideProps}
      />
      <AnimatedPath
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={isSelected ? 2 : 1.2}
        strokeDasharray={[approxLength, approxLength]}
        strokeDashoffset={reducedMotion ? 0 : approxLength}
        animatedProps={animatedSpineProps}
      />
    </G>
  );
}

function formatHourLabel(hour: number): string {
  const whole = Math.floor(hour);
  const mins = Math.round((hour - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/* ========================================================================== */
/* 1. WaterfallBridgeSvg — Month-on-Month Net Pay Waterfall                   */
/* ========================================================================== */

export interface WaterfallBridgeStep {
  id: string;
  label: string;
  amount: number;
  kind?: 'total' | 'increase' | 'decrease';
  detail?: string;
  headcount?: number;
}

export interface WaterfallBridgeSvgProps {
  steps: WaterfallBridgeStep[];
  currency?: string | null;
  height?: number;
  onSelectStep?: (step: WaterfallBridgeStep, index: number) => void;
  style?: StyleProp<ViewStyle>;
}

export function WaterfallBridgeSvg({
  steps,
  currency = 'INR',
  height = 210,
  onSelectStep,
  style,
}: WaterfallBridgeSvgProps) {
  const theme = useAppTheme();
  const svg = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion() ?? false;
  const { width: windowWidth } = useWindowDimensions();
  const entranceStyle = useChartEntranceStyle();
  const hatchId = useSafeSvgId('wf-hatch');
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, steps.length - 1));

  useEffect(() => {
    if (steps.length > 0 && selectedIndex >= steps.length) {
      setSelectedIndex(steps.length - 1);
    }
  }, [selectedIndex, steps.length]);

  const computed = useMemo(() => {
    let running = 0;
    const items = steps.map((step, idx) => {
      const kind: 'total' | 'increase' | 'decrease' =
        step.kind ??
        (idx === 0 || idx === steps.length - 1
          ? 'total'
          : step.amount >= 0
            ? 'increase'
            : 'decrease');

      let start = 0;
      let end = step.amount;
      if (kind === 'total') {
        start = 0;
        end = step.amount;
        running = step.amount;
      } else {
        start = running;
        end = running + step.amount;
        running = end;
      }

      return {
        step,
        kind,
        start,
        end,
        runningAfter: running,
      };
    });

    let minVal = 0;
    let maxVal = 0;
    for (const item of items) {
      minVal = Math.min(minVal, item.start, item.end);
      maxVal = Math.max(maxVal, item.start, item.end);
    }
    if (maxVal === minVal) {
      maxVal = minVal + 1;
    }
    const pad = (maxVal - minVal) * 0.14;
    return {
      items,
      domainMin: Math.min(0, minVal - pad * 0.4),
      domainMax: maxVal + pad,
    };
  }, [steps]);

  const activeItem = computed.items[selectedIndex] ?? computed.items[0];
  const leftAxisW = 54;
  const rightPad = 16;
  const topPad = 24;
  const bottomPad = 34;
  const slotWidth = 74;
  const viewportAvail = Math.max(260, windowWidth - 64);
  const chartWidth = Math.max(viewportAvail, leftAxisW + rightPad + computed.items.length * slotWidth);
  const plotHeight = Math.max(80, height - topPad - bottomPad);
  const range = Math.max(1, computed.domainMax - computed.domainMin);

  const yFor = (val: number) => topPad + ((computed.domainMax - val) / range) * plotHeight;
  const ticks = useMemo(() => {
    const count = 4;
    return Array.from({ length: count }, (_, i) => {
      const ratio = i / (count - 1);
      return computed.domainMax - ratio * range;
    });
  }, [computed.domainMax, range]);

  if (steps.length === 0) {
    return null;
  }

  return (
    <Animated.View style={[styles.chartBlock, entranceStyle, style]}>
      {activeItem ? (
        <View
          style={[
            styles.readoutStrip,
            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.readoutLeft}>
            <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
              {activeItem.step.label}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              {activeItem.step.detail ??
                (activeItem.kind === 'total'
                  ? 'Total net payroll'
                  : `Running net: ${formatCompactCurrency(activeItem.runningAfter, currency)}`)}
              {activeItem.step.headcount !== undefined
                ? ` · ${activeItem.step.headcount} people`
                : ''}
            </AppText>
          </View>
          <RollingNumber
            formatted={
              activeItem.kind === 'total'
                ? formatCurrency(activeItem.step.amount, currency)
                : formatSignedDelta(activeItem.step.amount, currency, false)
            }
            variant="cardTitle"
            color={
              activeItem.kind === 'increase'
                ? theme.success
                : activeItem.kind === 'decrease'
                  ? theme.danger
                  : theme.textPrimary
            }
          />
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollInner}
      >
        <Svg width={chartWidth} height={height}>
          <Defs>
            <Pattern
              id={hatchId}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke={svg.bgSurface}
                strokeWidth={2}
                strokeOpacity={theme.mode === 'dark' ? 0.24 : 0.34}
              />
            </Pattern>
          </Defs>

          {ticks.map((tickVal, idx) => {
            const y = yFor(tickVal);
            return (
              <G key={`tick-${idx}`}>
                <Line
                  x1={leftAxisW}
                  y1={y}
                  x2={chartWidth - rightPad}
                  y2={y}
                  stroke={svg.borderSubtle}
                  strokeWidth={1}
                  strokeDasharray={idx === ticks.length - 1 ? undefined : '3,3'}
                />
                <SvgText
                  x={leftAxisW - 8}
                  y={y + 4}
                  fontSize={10}
                  fill={svg.textMuted}
                  textAnchor="end"
                >
                  {formatCompactCurrency(tickVal, currency)}
                </SvgText>
              </G>
            );
          })}

          {computed.items.map((item, idx) => {
            const slotX = leftAxisW + idx * slotWidth;
            const barW = 36;
            const barX = slotX + (slotWidth - barW) / 2;
            const yTop = yFor(Math.max(item.start, item.end));
            const yBottom = yFor(Math.min(item.start, item.end));
            const barH = Math.max(5, yBottom - yTop);
            const isSelected = idx === selectedIndex;

            const fill =
              item.kind === 'total'
                ? svg.accentInfo
                : item.kind === 'increase'
                  ? svg.success
                  : svg.danger;

            const nextItem = computed.items[idx + 1];
            const connectorY = yFor(item.end);
            const nextBarX = leftAxisW + (idx + 1) * slotWidth + (slotWidth - barW) / 2;

            return (
              <G
                key={item.step.id}
                {...svgTapProps(() => {
                  impactLight();
                  setSelectedIndex(idx);
                  onSelectStep?.(item.step, idx);
                })}
              >
                {nextItem ? (
                  <Line
                    x1={barX + barW}
                    y1={connectorY}
                    x2={nextBarX}
                    y2={connectorY}
                    stroke={svg.border}
                    strokeWidth={1}
                    strokeDasharray="3,3"
                  />
                ) : null}

                {isSelected ? (
                  <Rect
                    x={barX - 4}
                    y={yTop - 4}
                    width={barW + 8}
                    height={barH + 8}
                    rx={9}
                    ry={9}
                    fill="none"
                    stroke={fill}
                    strokeWidth={1.5}
                    strokeOpacity={0.65}
                  />
                ) : null}

                <AnimatedWaterfallBar
                  index={idx}
                  barX={barX}
                  yTop={yTop}
                  barW={barW}
                  barH={barH}
                  fill={fill}
                  hatchId={hatchId}
                  isSelected={isSelected}
                  growDown={item.kind === 'decrease'}
                  reducedMotion={reducedMotion}
                />

                <SvgText
                  x={barX + barW / 2}
                  y={Math.max(13, yTop - 6)}
                  fontSize={10}
                  fontWeight={isSelected ? '700' : '600'}
                  fill={isSelected ? svg.textPrimary : svg.textSecondary}
                  textAnchor="middle"
                >
                  {item.kind === 'total'
                    ? formatCompactCurrency(item.step.amount, currency)
                    : formatSignedDelta(item.step.amount, currency, true)}
                </SvgText>

                <SvgText
                  x={barX + barW / 2}
                  y={height - 12}
                  fontSize={10}
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? svg.textPrimary : svg.textMuted}
                  textAnchor="middle"
                >
                  {item.step.label.length > 10 ? `${item.step.label.slice(0, 9)}…` : item.step.label}
                </SvgText>

                {/* Generous invisible hit column */}
                <Rect
                  x={slotX}
                  y={0}
                  width={slotWidth}
                  height={height}
                  fill={svg.bgSurface}
                  fillOpacity={0.001}
                />
              </G>
            );
          })}
        </Svg>
      </ScrollView>
    </Animated.View>
  );
}

/* ========================================================================== */
/* 2. StackedCostBarsSvg — 6–12 Month Payroll Cost Composition                */
/* ========================================================================== */

export interface StackedCostMonth {
  id?: string;
  month: string;
  base: number;
  allowances: number;
  overtime: number;
  statutory: number;
  headcount?: number;
}

export interface StackedCostBarsSvgProps {
  data: StackedCostMonth[];
  currency?: string | null;
  height?: number;
  onSelectMonth?: (item: StackedCostMonth, index: number) => void;
  style?: StyleProp<ViewStyle>;
}

export function StackedCostBarsSvg({
  data,
  currency = 'INR',
  height = 215,
  onSelectMonth,
  style,
}: StackedCostBarsSvgProps) {
  const theme = useAppTheme();
  const svg = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion() ?? false;
  const { width: windowWidth } = useWindowDimensions();
  const entranceStyle = useChartEntranceStyle();
  const hatchId = useSafeSvgId('sc-hatch');
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, data.length - 1));

  useEffect(() => {
    if (data.length > 0 && selectedIndex >= data.length) {
      setSelectedIndex(data.length - 1);
    }
  }, [data.length, selectedIndex]);

  const seriesMeta = useMemo(
    () => [
      { key: 'base' as const, label: 'Base', color: svg.accentInfo, dotColor: theme.accentInfo },
      {
        key: 'allowances' as const,
        label: 'Allowances',
        color: svg.accentViolet,
        dotColor: theme.accentViolet,
      },
      { key: 'overtime' as const, label: 'Overtime', color: svg.warning, dotColor: theme.warning },
      {
        key: 'statutory' as const,
        label: 'Employer Stat.',
        color: svg.success,
        dotColor: theme.success,
      },
    ],
    [svg, theme]
  );

  const maxTotal = useMemo(() => {
    let max = 1;
    for (const d of data) {
      const total =
        Math.max(0, d.base) +
        Math.max(0, d.allowances) +
        Math.max(0, d.overtime) +
        Math.max(0, d.statutory);
      if (total > max) max = total;
    }
    return max * 1.15;
  }, [data]);

  if (data.length === 0) return null;

  const active = data[selectedIndex] ?? data[data.length - 1];
  const activeTotal =
    Math.max(0, active.base) +
    Math.max(0, active.allowances) +
    Math.max(0, active.overtime) +
    Math.max(0, active.statutory);

  const leftAxisW = 52;
  const rightPad = 14;
  const topPad = 18;
  const bottomPad = 30;
  const slotWidth = 46;
  const viewportAvail = Math.max(260, windowWidth - 64);
  const chartWidth = Math.max(viewportAvail, leftAxisW + rightPad + data.length * slotWidth);
  const plotHeight = Math.max(84, height - topPad - bottomPad);

  const yFor = (val: number) => topPad + ((maxTotal - val) / maxTotal) * plotHeight;
  const ticks = [maxTotal, maxTotal * 0.66, maxTotal * 0.33, 0];

  return (
    <Animated.View style={[styles.chartBlock, entranceStyle, style]}>
      <View
        style={[
          styles.readoutStrip,
          { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
        ]}
      >
        <View style={styles.readoutLeft}>
          <AppText variant="captionSemiBold" color={theme.textPrimary}>
            {active.month}
            {active.headcount !== undefined ? ` · ${active.headcount} employees` : ''}
          </AppText>
          <View style={styles.inlineChipRow}>
            {seriesMeta.map((s) => (
              <View key={s.key} style={styles.inlineLegendItem}>
                <View style={[styles.legendDot, { backgroundColor: s.dotColor }]} />
                <AppText variant="micro" color={theme.textSecondary} tabular>
                  {formatCompactCurrency(active[s.key], currency)}
                </AppText>
              </View>
            ))}
          </View>
        </View>
        <RollingNumber
          formatted={formatCompactCurrency(activeTotal, currency)}
          variant="cardTitle"
          color={theme.textPrimary}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollInner}
      >
        <Svg width={chartWidth} height={height}>
          <Defs>
            <Pattern
              id={hatchId}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke={svg.bgSurface}
                strokeWidth={2}
                strokeOpacity={theme.mode === 'dark' ? 0.22 : 0.32}
              />
            </Pattern>
          </Defs>

          {ticks.map((t, idx) => {
            const y = yFor(t);
            return (
              <G key={`sc-tick-${idx}`}>
                <Line
                  x1={leftAxisW}
                  y1={y}
                  x2={chartWidth - rightPad}
                  y2={y}
                  stroke={svg.borderSubtle}
                  strokeWidth={1}
                  strokeDasharray={idx === ticks.length - 1 ? undefined : '3,3'}
                />
                <SvgText
                  x={leftAxisW - 8}
                  y={y + 4}
                  fontSize={10}
                  fill={svg.textMuted}
                  textAnchor="end"
                >
                  {formatCompactCurrency(t, currency)}
                </SvgText>
              </G>
            );
          })}

          {data.map((item, idx) => {
            const slotX = leftAxisW + idx * slotWidth;
            const barW = 24;
            const barX = slotX + (slotWidth - barW) / 2;
            const isSelected = idx === selectedIndex;

            let cumulative = 0;
            const segments = seriesMeta
              .map((s) => {
                const v = Math.max(0, item[s.key]);
                const start = cumulative;
                cumulative += v;
                return {
                  key: s.key,
                  color: s.color,
                  yTop: yFor(cumulative),
                  yBottom: yFor(start),
                  value: v,
                };
              })
              .filter((seg) => seg.value > 0);

            const totalTopY = yFor(cumulative);
            const totalHeight = Math.max(4, yFor(0) - totalTopY);

            return (
              <G
                key={item.id ?? `${item.month}-${idx}`}
                {...svgTapProps(() => {
                  impactLight();
                  setSelectedIndex(idx);
                  onSelectMonth?.(item, idx);
                })}
              >
                {isSelected ? (
                  <Rect
                    x={barX - 4}
                    y={totalTopY - 4}
                    width={barW + 8}
                    height={totalHeight + 8}
                    rx={8}
                    ry={8}
                    fill={svg.bgBrandSoft}
                    stroke={svg.border}
                    strokeWidth={1}
                  />
                ) : null}

                {segments.map((seg, sIdx) => {
                  const segH = Math.max(2, seg.yBottom - seg.yTop - (sIdx > 0 ? 1 : 0));
                  const isTop = sIdx === segments.length - 1;
                  return (
                    <AnimatedStackedBarSegment
                      key={seg.key}
                      monthIndex={idx}
                      segIndex={sIdx}
                      barX={barX}
                      yTop={seg.yTop}
                      barW={barW}
                      segH={segH}
                      rx={isTop ? 5 : 2}
                      fill={seg.color}
                      hatchId={hatchId}
                      isSelected={isSelected}
                      reducedMotion={reducedMotion}
                    />
                  );
                })}

                <SvgText
                  x={barX + barW / 2}
                  y={height - 10}
                  fontSize={10}
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? svg.textPrimary : svg.textMuted}
                  textAnchor="middle"
                >
                  {item.month}
                </SvgText>

                <Rect
                  x={slotX}
                  y={0}
                  width={slotWidth}
                  height={height}
                  fill={svg.bgSurface}
                  fillOpacity={0.001}
                />
              </G>
            );
          })}
        </Svg>
      </ScrollView>

      <View style={styles.legendRow}>
        {seriesMeta.map((s) => (
          <View key={s.key} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: s.dotColor }]} />
            <AppText variant="micro" color={theme.textSecondary}>
              {s.label}
            </AppText>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

/* ========================================================================== */
/* 3. CutoffClockSvg — Bank Cut-off Clock Timeline (06:00–18:00)              */
/* ========================================================================== */

export interface CutoffRailWindow {
  id: string;
  name: string;
  railType: 'instant' | 'same_day' | 'next_day';
  startHour: number;
  cutoffHour: number;
  settlementLabel: string;
  feeLabel?: string;
  recommended?: boolean;
}

export interface CutoffClockSvgProps {
  rails?: CutoffRailWindow[];
  /** Current local hour as decimal (e.g., 13.5 for 13:30). Defaults to current time. */
  currentHour?: number;
  startHour?: number;
  endHour?: number;
  onSelectRail?: (rail: CutoffRailWindow) => void;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_CUTOFF_RAILS: CutoffRailWindow[] = [
  {
    id: 'instant',
    name: 'Instant',
    railType: 'instant',
    startHour: 6,
    cutoffHour: 18,
    settlementLabel: '24/7 real-time (< 30s)',
    feeLabel: 'Low instant rail fee',
    recommended: true,
  },
  {
    id: 'same_day',
    name: 'Same-day',
    railType: 'same_day',
    startHour: 6,
    cutoffHour: 15.5,
    settlementLabel: 'Same business day by 18:00',
    feeLabel: 'Standard clearing',
  },
  {
    id: 'next_day',
    name: 'Next-day',
    railType: 'next_day',
    startHour: 6,
    cutoffHour: 17,
    settlementLabel: 'T+1 morning batch (09:00)',
    feeLabel: 'Zero-fee batch rail',
  },
];

function resolveRailColor(railType: CutoffRailWindow['railType'], svg: StringThemePalette): string {
  switch (railType) {
    case 'instant':
      return svg.success;
    case 'same_day':
      return svg.accentInfo;
    case 'next_day':
    default:
      return svg.warning;
  }
}

export function CutoffClockSvg({
  rails = DEFAULT_CUTOFF_RAILS,
  currentHour,
  startHour = 6,
  endHour = 18,
  onSelectRail,
  style,
}: CutoffClockSvgProps) {
  const theme = useAppTheme();
  const svg = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion() ?? false;
  const { width: windowWidth } = useWindowDimensions();
  const entranceStyle = useChartEntranceStyle();
  const hatchId = useSafeSvgId('cc-hatch');
  const [selectedId, setSelectedId] = useState<string>(rails[0]?.id ?? 'instant');

  const nowHour = useMemo(() => {
    if (typeof currentHour === 'number' && Number.isFinite(currentHour)) {
      return currentHour;
    }
    const now = new Date();
    return now.getHours() + now.getMinutes() / 60;
  }, [currentHour]);

  const activeRail = rails.find((r) => r.id === selectedId) ?? rails[0];
  const labelW = 78;
  const rightPad = 18;
  const topPad = 28;
  const rowHeight = 36;
  const bottomPad = 24;
  const svgHeight = topPad + rails.length * rowHeight + bottomPad;
  const viewportAvail = Math.max(300, windowWidth - 64);
  const svgWidth = Math.max(viewportAvail, 360);
  const trackW = svgWidth - labelW - rightPad;
  const spanHours = Math.max(1, endHour - startHour);

  const xForHour = (h: number) => {
    const clamped = Math.max(startHour, Math.min(endHour, h));
    return labelW + ((clamped - startHour) / spanHours) * trackW;
  };

  const hourTicks = useMemo(() => {
    const list: number[] = [];
    for (let h = startHour; h <= endHour; h += 2) {
      list.push(h);
    }
    return list;
  }, [endHour, startHour]);

  const isNowInWindow = nowHour >= startHour && nowHour <= endHour;
  const nowX = xForHour(nowHour);

  const activeIsOpen = activeRail ? nowHour < activeRail.cutoffHour || activeRail.railType === 'instant' : false;
  const remainingMins = activeRail
    ? Math.max(0, Math.round((activeRail.cutoffHour - nowHour) * 60))
    : 0;
  const remainingText =
    activeRail?.railType === 'instant'
      ? 'Always open'
      : activeIsOpen
        ? `${Math.floor(remainingMins / 60)}h ${remainingMins % 60}m left`
        : 'Cut-off passed';

  return (
    <Animated.View style={[styles.chartBlock, entranceStyle, style]}>
      {activeRail ? (
        <View
          style={[
            styles.readoutStrip,
            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.readoutLeft}>
            <View style={styles.inlineTitleRow}>
              <AppSymbol name="clock" size={13} color={theme.textPrimary} weight="semibold" />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {activeRail.name} Rail
              </AppText>
              <AppText variant="micro" color={theme.textMuted} tabular>
                Cut-off {formatHourLabel(activeRail.cutoffHour)}
              </AppText>
            </View>
            <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
              {activeRail.settlementLabel}
              {activeRail.feeLabel ? ` · ${activeRail.feeLabel}` : ''}
            </AppText>
          </View>
          <PaydeskStatusPill
            label={remainingText}
            tone={activeIsOpen ? 'ready' : 'warning'}
          />
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollInner}
      >
        <Svg width={svgWidth} height={svgHeight}>
          <Defs>
            <Pattern
              id={hatchId}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke={svg.bgSurface}
                strokeWidth={2}
                strokeOpacity={theme.mode === 'dark' ? 0.24 : 0.34}
              />
            </Pattern>
          </Defs>

          {hourTicks.map((h) => {
            const x = xForHour(h);
            return (
              <G key={`hr-${h}`}>
                <Line
                  x1={x}
                  y1={topPad - 4}
                  x2={x}
                  y2={svgHeight - bottomPad}
                  stroke={svg.borderSubtle}
                  strokeWidth={1}
                  strokeDasharray="2,3"
                />
                <SvgText
                  x={x}
                  y={svgHeight - 6}
                  fontSize={10}
                  fill={svg.textMuted}
                  textAnchor="middle"
                >
                  {formatHourLabel(h)}
                </SvgText>
              </G>
            );
          })}

          {rails.map((rail, idx) => {
            const rowY = topPad + idx * rowHeight;
            const barY = rowY + 8;
            const barH = 18;
            const xStart = xForHour(rail.startHour);
            const xCut = xForHour(rail.cutoffHour);
            const color = resolveRailColor(rail.railType, svg);
            const isSelected = rail.id === activeRail?.id;

            return (
              <G
                key={rail.id}
                {...svgTapProps(() => {
                  impactLight();
                  setSelectedId(rail.id);
                  onSelectRail?.(rail);
                })}
              >
                {isSelected ? (
                  <Rect
                    x={2}
                    y={rowY + 1}
                    width={svgWidth - 4}
                    height={rowHeight - 2}
                    rx={10}
                    ry={10}
                    fill={svg.bgBrandSoft}
                    fillOpacity={0.55}
                  />
                ) : null}

                <SvgText
                  x={10}
                  y={barY + 13}
                  fontSize={11}
                  fontWeight={isSelected ? '700' : '600'}
                  fill={isSelected ? svg.textPrimary : svg.textSecondary}
                >
                  {rail.name}
                </SvgText>

                {/* Full track */}
                <Rect
                  x={labelW}
                  y={barY}
                  width={trackW}
                  height={barH}
                  rx={6}
                  ry={6}
                  fill={svg.bgSurfaceAlt}
                  stroke={svg.borderSubtle}
                  strokeWidth={1}
                />

                {/* Active window bar with diagonal hatch & animated cut-off marker */}
                <AnimatedCutoffRailBar
                  index={idx}
                  xStart={xStart}
                  barY={barY}
                  targetWidth={Math.max(8, xCut - xStart)}
                  barH={barH}
                  color={color}
                  hatchId={hatchId}
                  isSelected={isSelected}
                  bgSurface={svg.bgSurface}
                  reducedMotion={reducedMotion}
                />
              </G>
            );
          })}

          {/* Current time indicator */}
          {isNowInWindow ? (
            <G>
              <Line
                x1={nowX}
                y1={18}
                x2={nowX}
                y2={svgHeight - bottomPad}
                stroke={svg.danger}
                strokeWidth={1.5}
                strokeDasharray="3,2"
              />
              <Rect
                x={Math.max(labelW, Math.min(svgWidth - 48, nowX - 22))}
                y={4}
                width={44}
                height={15}
                rx={7.5}
                ry={7.5}
                fill={svg.danger}
              />
              <SvgText
                x={Math.max(labelW + 22, Math.min(svgWidth - 26, nowX))}
                y={14.5}
                fontSize={9}
                fontWeight="700"
                fill={svg.bgSurface}
                textAnchor="middle"
              >
                {formatHourLabel(nowHour)}
              </SvgText>
            </G>
          ) : null}
        </Svg>
      </ScrollView>
    </Animated.View>
  );
}

/* ========================================================================== */
/* 4. OvertimeHeatmapGrid — Employee × Day / Weekday Intensity Grid           */
/* ========================================================================== */

export interface OvertimeHeatmapCell {
  key: string;
  label: string;
  hours: number;
  status?: 'normal' | 'overtime' | 'excess' | 'absent' | 'leave';
}

export interface OvertimeHeatmapRow {
  id: string;
  employeeName: string;
  department?: string;
  totalHours?: number;
  cells: OvertimeHeatmapCell[];
}

export interface OvertimeHeatmapGridProps {
  rows: OvertimeHeatmapRow[];
  columns?: string[];
  maxHours?: number;
  onSelectCell?: (row: OvertimeHeatmapRow, cell: OvertimeHeatmapCell) => void;
  style?: StyleProp<ViewStyle>;
}

export function OvertimeHeatmapGrid({
  rows,
  columns,
  maxHours,
  onSelectCell,
  style,
}: OvertimeHeatmapGridProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion() ?? false;
  const entranceStyle = useChartEntranceStyle();
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [selected, setSelected] = useState<{ rowId: string; cellKey: string } | null>(null);
  const lastSelectionRef = useRef<{ row: OvertimeHeatmapRow; cell: OvertimeHeatmapCell } | null>(null);

  const derivedColumns = useMemo(() => {
    if (columns && columns.length > 0) return columns;
    const first = rows[0];
    return first ? first.cells.map((c) => c.label) : [];
  }, [columns, rows]);

  const peakHours = useMemo(() => {
    if (maxHours && maxHours > 0) return maxHours;
    let max = 4;
    for (const row of rows) {
      for (const cell of row.cells) {
        if (cell.hours > max) max = cell.hours;
      }
    }
    return max;
  }, [maxHours, rows]);

  const activeSelection = useMemo(() => {
    if (!selected) return null;
    const row = rows.find((r) => r.id === selected.rowId);
    const cell = row?.cells.find((c) => c.key === selected.cellKey);
    return row && cell ? { row, cell } : null;
  }, [rows, selected]);

  if (activeSelection) {
    lastSelectionRef.current = activeSelection;
  }
  const displayedSelection = activeSelection ?? lastSelectionRef.current;

  const resolveCellStyle = (cell: OvertimeHeatmapCell) => {
    if (cell.status === 'absent') {
      return { bg: theme.bgDangerSoft, fg: theme.danger, label: 'ABS' };
    }
    if (cell.status === 'leave') {
      return { bg: theme.bgVioletSoft, fg: theme.accentViolet, label: 'LV' };
    }
    if (cell.status === 'excess' || cell.hours >= peakHours * 0.85) {
      return { bg: theme.danger, fg: theme.textOnBrand, label: `${cell.hours.toFixed(1)}h` };
    }
    if (cell.hours >= peakHours * 0.5) {
      return { bg: theme.warning, fg: theme.textOnBrand, label: `${cell.hours.toFixed(1)}h` };
    }
    if (cell.hours > 0) {
      return { bg: theme.bgWarningSoft, fg: theme.warning, label: `${cell.hours.toFixed(1)}h` };
    }
    return { bg: theme.bgSurfaceAlt, fg: theme.textMuted, label: '—' };
  };

  if (rows.length === 0) return null;

  return (
    <Animated.View style={[styles.chartBlock, entranceStyle, style]}>
      <MotionPresence visible={Boolean(activeSelection)}>
        {displayedSelection ? (
          <View
            style={[
              styles.readoutStrip,
              { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
            ]}
          >
            <View style={styles.readoutLeft}>
              <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                {displayedSelection.row.employeeName} · {displayedSelection.cell.label}
              </AppText>
              <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                {displayedSelection.row.department ?? 'Shift attendance'}
                {displayedSelection.cell.status
                  ? ` · ${displayedSelection.cell.status.toUpperCase()}`
                  : ''}
              </AppText>
            </View>
            {displayedSelection.cell.hours > 0 ? (
              <RollingNumber
                formatted={`${displayedSelection.cell.hours.toFixed(1)}h OT`}
                variant="bodySemiBold"
                color={theme.textPrimary}
              />
            ) : (
              <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                {displayedSelection.cell.status === 'leave'
                  ? 'On Leave'
                  : displayedSelection.cell.status === 'absent'
                    ? 'Absent'
                    : '0.0h'}
              </AppText>
            )}
          </View>
        ) : null}
      </MotionPresence>

      <View style={styles.heatmapFrame}>
        {/* Fixed Left Employee Column */}
        <View style={[styles.heatmapNameCol, { borderRightColor: theme.borderSubtle }]}>
          <View style={styles.heatmapHeaderCell}>
            <AppText variant="micro" color={theme.textMuted}>
              EMPLOYEE
            </AppText>
          </View>
          {rows.map((row) => {
            const totalOt =
              row.totalHours ?? row.cells.reduce((acc, c) => acc + Math.max(0, c.hours), 0);
            return (
              <View key={row.id} style={styles.heatmapNameRow}>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {row.employeeName}
                </AppText>
                <AppText variant="micro" color={theme.textMuted} tabular numberOfLines={1}>
                  {totalOt.toFixed(1)}h total
                </AppText>
              </View>
            );
          })}
        </View>

        {/* Horizontally Scrollable Intensity Cells */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.heatmapScrollContent}
        >
          <View>
            <View style={styles.heatmapDayHeaderRow}>
              {derivedColumns.map((col, idx) => (
                <View key={`col-${idx}`} style={styles.heatmapColHeader}>
                  <AppText variant="micro" color={theme.textMuted} tabular numberOfLines={1}>
                    {col}
                  </AppText>
                </View>
              ))}
            </View>

            {rows.map((row, rowIdx) => (
              <View key={row.id} style={styles.heatmapCellRow}>
                {row.cells.map((cell, colIdx) => {
                  const visual = resolveCellStyle(cell);
                  const isSelected =
                    selected?.rowId === row.id && selected?.cellKey === cell.key;
                  return (
                    <AnimatedHeatmapCell
                      key={cell.key}
                      staggerIndex={rowIdx * 4 + colIdx}
                      label={visual.label}
                      bg={visual.bg}
                      fg={visual.fg}
                      highlightColor={highlightColor}
                      borderColor={isSelected ? theme.brandPrimary : theme.borderSubtle}
                      isSelected={isSelected}
                      accessibilityLabel={`${row.employeeName} ${cell.label} ${cell.hours} hours`}
                      reducedMotion={reducedMotion}
                      onPress={() => {
                        impactLight();
                        setSelected({ rowId: row.id, cellKey: cell.key });
                        onSelectCell?.(row, cell);
                      }}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Intensity Legend */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendSwatch,
              { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
            ]}
          />
          <AppText variant="micro" color={theme.textSecondary}>
            0h
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: theme.bgWarningSoft }]} />
          <AppText variant="micro" color={theme.textSecondary}>
            Light OT
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: theme.warning }]} />
          <AppText variant="micro" color={theme.textSecondary}>
            High OT
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: theme.danger }]} />
          <AppText variant="micro" color={theme.textSecondary}>
            Cap Exceeded
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: theme.bgVioletSoft }]} />
          <AppText variant="micro" color={theme.textSecondary}>
            Leave
          </AppText>
        </View>
      </View>
    </Animated.View>
  );
}

/* ========================================================================== */
/* 5. SankeySummarySvg — Multi-Bank Disbursement Flow Visual                  */
/* ========================================================================== */

export interface SankeyFundingAccount {
  id?: string;
  name: string;
  bankName?: string;
  mask?: string;
  openingBalance: number;
}

export interface SankeyDestination {
  id: string;
  bankName: string;
  rail?: string;
  employeeCount: number;
  amount: number;
  status?: 'ready' | 'processing' | 'settled' | 'warning';
  tone?: HatchedBarTone;
}

export interface SankeySummarySvgProps {
  fundingAccount: SankeyFundingAccount;
  destinations: SankeyDestination[];
  remainingBalance?: number;
  currency?: string | null;
  onSelectDestination?: (destination: SankeyDestination) => void;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_DEST_TONES: HatchedBarTone[] = ['primary', 'success', 'amber', 'neutral'];

function statusToPillTone(status?: SankeyDestination['status']): PaydeskStatusTone {
  switch (status) {
    case 'settled':
    case 'ready':
      return 'ready';
    case 'processing':
      return 'pending';
    case 'warning':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function SankeySummarySvg({
  fundingAccount,
  destinations,
  remainingBalance,
  currency = 'INR',
  onSelectDestination,
  style,
}: SankeySummarySvgProps) {
  const theme = useAppTheme();
  const svg = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion() ?? false;
  const { width: windowWidth } = useWindowDimensions();
  const entranceStyle = useChartEntranceStyle();
  const hatchId = useSafeSvgId('sk-hatch');

  const [selectedId, setSelectedId] = useState<string>(destinations[0]?.id ?? '');

  const totalOutflow = useMemo(
    () => destinations.reduce((acc, d) => acc + Math.max(0, d.amount), 0),
    [destinations]
  );

  const computedRemaining =
    remainingBalance !== undefined
      ? remainingBalance
      : fundingAccount.openingBalance - totalOutflow;
  const isShortfall = computedRemaining < 0;

  const activeDest = destinations.find((d) => d.id === selectedId) ?? destinations[0];

  const viewportAvail = Math.max(320, windowWidth - 64);
  const svgWidth = Math.max(viewportAvail, 384);
  const sourceW = 122;
  const destW = 148;
  const leftX = 6;
  const rightX = svgWidth - destW - 6;
  const nodeH = 44;
  const nodeGap = 10;
  const totalNodes = destinations.length + 1; // destinations + remaining balance node
  const topPad = 10;
  const svgHeight = Math.max(150, topPad * 2 + totalNodes * nodeH + (totalNodes - 1) * nodeGap);
  const sourceH = Math.min(svgHeight - 24, Math.max(88, totalNodes * 28));
  const sourceY = (svgHeight - sourceH) / 2;

  const denom = Math.max(fundingAccount.openingBalance, totalOutflow, 1);

  return (
    <Animated.View style={[styles.chartBlock, entranceStyle, style]}>
      {activeDest ? (
        <View
          style={[
            styles.readoutStrip,
            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.readoutLeft}>
            <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
              {activeDest.bankName}
              {activeDest.rail ? ` · ${activeDest.rail}` : ''}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary} tabular numberOfLines={1}>
              {activeDest.employeeCount} recipients ·{' '}
              {Math.round((activeDest.amount / Math.max(totalOutflow, 1)) * 100)}% of batch
            </AppText>
          </View>
          <View style={styles.readoutRightCol}>
            <RollingNumber
              formatted={formatCompactCurrency(activeDest.amount, currency)}
              variant="bodySemiBold"
              color={theme.textPrimary}
            />
            {activeDest.status ? (
              <PaydeskStatusPill
                label={activeDest.status}
                tone={statusToPillTone(activeDest.status)}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollInner}
      >
        <Svg width={svgWidth} height={svgHeight}>
          <Defs>
            <Pattern
              id={hatchId}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke={svg.bgSurface}
                strokeWidth={2}
                strokeOpacity={theme.mode === 'dark' ? 0.2 : 0.3}
              />
            </Pattern>
          </Defs>

          {/* Ribbons from Funding Account -> Bank Destinations + Remaining Buffer */}
          {(() => {
            let srcCursorY = sourceY + 10;
            const usableSrcH = Math.max(20, sourceH - 20);
            const flowElements: React.ReactNode[] = [];

            destinations.forEach((dest, idx) => {
              const share = Math.max(0.06, dest.amount / denom);
              const strokeW = Math.max(4, Math.min(22, share * usableSrcH));
              const startY = Math.min(sourceY + sourceH - 12, srcCursorY + strokeW / 2);
              srcCursorY += Math.min(strokeW + 3, usableSrcH / Math.max(totalNodes, 1));

              const destY = topPad + idx * (nodeH + nodeGap);
              const endY = destY + nodeH / 2;
              const x1 = leftX + sourceW;
              const x2 = rightX;
              const c1 = x1 + (x2 - x1) * 0.48;
              const c2 = x1 + (x2 - x1) * 0.52;

              const tone = dest.tone ?? DEFAULT_DEST_TONES[idx % DEFAULT_DEST_TONES.length];
              const color = resolveHatchedToneColor(tone, svg);
              const isSelected = dest.id === activeDest?.id;

              const d = `M ${x1} ${startY} C ${c1} ${startY}, ${c2} ${endY}, ${x2} ${endY}`;
              const approxLength = Math.max(80, Math.round(Math.hypot(x2 - x1, endY - startY) * 1.25));

              flowElements.push(
                <AnimatedSankeyRibbon
                  key={`flow-${dest.id}`}
                  index={idx}
                  d={d}
                  approxLength={approxLength}
                  strokeW={strokeW}
                  color={color}
                  isSelected={isSelected}
                  reducedMotion={reducedMotion}
                  onTap={() => {
                    impactLight();
                    setSelectedId(dest.id);
                    onSelectDestination?.(dest);
                  }}
                />
              );
            });

            // Remaining Balance flow
            const remIdx = destinations.length;
            const remY = topPad + remIdx * (nodeH + nodeGap) + nodeH / 2;
            const remStartY = sourceY + sourceH - 12;
            const x1 = leftX + sourceW;
            const x2 = rightX;
            const c1 = x1 + (x2 - x1) * 0.48;
            const c2 = x1 + (x2 - x1) * 0.52;
            const remColor = isShortfall ? svg.danger : svg.textMuted;

            flowElements.push(
              <Path
                key="flow-remaining"
                d={`M ${x1} ${remStartY} C ${c1} ${remStartY}, ${c2} ${remY}, ${x2} ${remY}`}
                fill="none"
                stroke={remColor}
                strokeWidth={3}
                strokeDasharray="4,3"
                strokeOpacity={0.7}
              />
            );

            return flowElements;
          })()}

          {/* Left Funding Source Node */}
          <G>
            <Rect
              x={leftX}
              y={sourceY}
              width={sourceW}
              height={sourceH}
              rx={12}
              ry={12}
              fill={svg.bgSurfaceAlt}
              stroke={svg.border}
              strokeWidth={1}
            />
            <Rect
              x={leftX}
              y={sourceY}
              width={6}
              height={sourceH}
              rx={3}
              ry={3}
              fill={svg.accentInfo}
            />
            <SvgText
              x={leftX + 14}
              y={sourceY + 22}
              fontSize={9}
              fontWeight="600"
              fill={svg.textMuted}
            >
              FUNDING ACCOUNT
            </SvgText>
            <SvgText
              x={leftX + 14}
              y={sourceY + 38}
              fontSize={11}
              fontWeight="700"
              fill={svg.textPrimary}
            >
              {fundingAccount.name.length > 14
                ? `${fundingAccount.name.slice(0, 13)}…`
                : fundingAccount.name}
            </SvgText>
            {fundingAccount.mask ? (
              <SvgText x={leftX + 14} y={sourceY + 52} fontSize={9.5} fill={svg.textSecondary}>
                {fundingAccount.mask}
              </SvgText>
            ) : null}
            <SvgText
              x={leftX + 14}
              y={sourceY + sourceH - 14}
              fontSize={12}
              fontWeight="700"
              fill={svg.accentInfo}
            >
              {formatCompactCurrency(fundingAccount.openingBalance, currency)}
            </SvgText>
          </G>

          {/* Right Bank Destination Cards */}
          {destinations.map((dest, idx) => {
            const y = topPad + idx * (nodeH + nodeGap);
            const tone = dest.tone ?? DEFAULT_DEST_TONES[idx % DEFAULT_DEST_TONES.length];
            const color = resolveHatchedToneColor(tone, svg);
            const isSelected = dest.id === activeDest?.id;

            return (
              <G
                key={dest.id}
                {...svgTapProps(() => {
                  impactLight();
                  setSelectedId(dest.id);
                  onSelectDestination?.(dest);
                })}
              >
                <Rect
                  x={rightX}
                  y={y}
                  width={destW}
                  height={nodeH}
                  rx={10}
                  ry={10}
                  fill={isSelected ? svg.bgBrandSoft : svg.bgSurfaceAlt}
                  stroke={isSelected ? color : svg.border}
                  strokeWidth={isSelected ? 1.5 : 1}
                />
                <Rect x={rightX} y={y} width={5} height={nodeH} rx={2.5} ry={2.5} fill={color} />
                <Rect
                  x={rightX}
                  y={y}
                  width={5}
                  height={nodeH}
                  rx={2.5}
                  ry={2.5}
                  fill={`url(#${hatchId})`}
                />
                <SvgText
                  x={rightX + 12}
                  y={y + 17}
                  fontSize={11}
                  fontWeight="700"
                  fill={svg.textPrimary}
                >
                  {dest.bankName.length > 16 ? `${dest.bankName.slice(0, 15)}…` : dest.bankName}
                </SvgText>
                <SvgText x={rightX + 12} y={y + 32} fontSize={9.5} fill={svg.textSecondary}>
                  {dest.employeeCount} emp · {formatCompactCurrency(dest.amount, currency)}
                </SvgText>
              </G>
            );
          })}

          {/* Remaining Balance Node */}
          {(() => {
            const remY = topPad + destinations.length * (nodeH + nodeGap);
            const accent = isShortfall ? svg.danger : svg.success;
            return (
              <G>
                <Rect
                  x={rightX}
                  y={remY}
                  width={destW}
                  height={nodeH}
                  rx={10}
                  ry={10}
                  fill={isShortfall ? svg.bgDangerSoft : svg.bgSuccessSoft}
                  stroke={accent}
                  strokeWidth={1}
                  strokeDasharray="3,2"
                />
                <SvgText
                  x={rightX + 12}
                  y={remY + 17}
                  fontSize={10.5}
                  fontWeight="700"
                  fill={accent}
                >
                  {isShortfall ? 'Funding Shortfall' : 'Remaining Balance'}
                </SvgText>
                <SvgText
                  x={rightX + 12}
                  y={remY + 32}
                  fontSize={10.5}
                  fontWeight="600"
                  fill={svg.textPrimary}
                >
                  {formatCompactCurrency(computedRemaining, currency)}
                </SvgText>
              </G>
            );
          })()}
        </Svg>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chartBlock: {
    width: '100%',
    minWidth: 0,
    gap: Spacing.sm + 2,
  },
  scrollInner: {
    paddingRight: 4,
  },
  readoutStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  readoutLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  readoutRightCol: {
    alignItems: 'flex-end',
    gap: 3,
    flexShrink: 0,
  },
  inlineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  inlineChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  inlineLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
  legendSwatch: {
    width: 11,
    height: 11,
    borderRadius: 3,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  heatmapFrame: {
    flexDirection: 'row',
    width: '100%',
    minWidth: 0,
  },
  heatmapNameCol: {
    width: 112,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingRight: 8,
    gap: 6,
  },
  heatmapHeaderCell: {
    height: 24,
    justifyContent: 'center',
  },
  heatmapNameRow: {
    height: 36,
    justifyContent: 'center',
    gap: 1,
  },
  heatmapScrollContent: {
    paddingLeft: 8,
    paddingRight: 4,
  },
  heatmapDayHeaderRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
  },
  heatmapColHeader: {
    width: 44,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatmapCellRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
  },
  heatmapCell: {
    width: 44,
    height: 36,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  heatmapCellLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: 10,
  },
});
