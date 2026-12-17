import React, { useEffect, useId, useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Line, Pattern, Rect } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { IOS26_MOTION } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme, type StringThemePalette } from '@/theme/tokens';

export type HatchedBarTone = 'primary' | 'success' | 'amber' | 'danger' | 'neutral';

export interface HatchedBarSegment {
  id?: string;
  value: number;
  tone: HatchedBarTone;
  label?: string;
  hatched?: boolean;
}

export interface HatchedBarProps {
  /** Single-bar value (0..max). Ignored when `segments` is supplied. */
  value?: number;
  /** Maximum value for computing fill ratios (default 100, or sum of segments when > 100). */
  max?: number;
  /** Semantic color tone for single-bar mode. */
  tone?: HatchedBarTone;
  /** Optional multi-segment stacked bar configuration. */
  segments?: HatchedBarSegment[];
  /** Bar height in px (default 10). */
  height?: number;
  /** Corner radius in px (defaults to half of height). */
  radius?: number;
  /** Render diagonal 45-degree hatch overlay (default true). */
  hatched?: boolean;
  /** Render background track (default true). */
  showTrack?: boolean;
  /** Animation duration in ms (default 480). */
  durationMs?: number;
  /** Optional container style. */
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const AnimatedRect = createAnimatedSvgComponent(Rect);

export function resolveHatchedToneColor(tone: HatchedBarTone, palette: StringThemePalette): string {
  switch (tone) {
    case 'primary':
      return palette.accentInfo;
    case 'success':
      return palette.success;
    case 'amber':
      return palette.warning;
    case 'danger':
      return palette.danger;
    case 'neutral':
    default:
      return palette.textMuted;
  }
}

interface AnimatedSegmentProps {
  index: number;
  targetX: number;
  targetWidth: number;
  height: number;
  fill: string;
  patternId: string | null;
  reducedMotion: boolean;
  durationMs: number;
  gap: number;
}

function AnimatedHatchedSegment({
  index,
  targetX,
  targetWidth,
  height,
  fill,
  patternId,
  reducedMotion,
  durationMs,
  gap,
}: AnimatedSegmentProps) {
  const animProgress = useSharedValue(reducedMotion ? 1 : 0);
  const fadeOpacity = useSharedValue(reducedMotion ? 0 : 1);

  useEffect(() => {
    if (reducedMotion) {
      animProgress.set(1);
      fadeOpacity.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    fadeOpacity.set(1);
    const delayMs = Math.min(index, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs;
    animProgress.set(
      withDelay(
        delayMs,
        durationMs !== 480
          ? withTiming(1, {
              duration: durationMs,
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            })
          : withSpring(1, IOS26_MOTION.revealSpring)
      )
    );
  }, [animProgress, durationMs, fadeOpacity, index, reducedMotion, targetWidth]);

  const effectiveWidth = Math.max(0, targetWidth - gap);

  const animatedBaseProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1.04, animProgress.get()));
    return {
      x: targetX * Math.min(1, p),
      width: Math.max(0, effectiveWidth * Math.min(1, p)),
      fillOpacity: fadeOpacity.get(),
    };
  });

  const animatedHatchProps = useAnimatedProps(() => {
    const p = Math.max(0, Math.min(1.04, animProgress.get()));
    return {
      x: targetX * Math.min(1, p),
      width: Math.max(0, effectiveWidth * Math.min(1, p)),
      fillOpacity: fadeOpacity.get(),
    };
  });

  return (
    <>
      <AnimatedRect
        x={reducedMotion ? targetX : 0}
        y={0}
        width={reducedMotion ? effectiveWidth : 0}
        height={height}
        fill={fill}
        animatedProps={animatedBaseProps}
      />
      {patternId ? (
        <AnimatedRect
          x={reducedMotion ? targetX : 0}
          y={0}
          width={reducedMotion ? effectiveWidth : 0}
          height={height}
          fill={`url(#${patternId})`}
          animatedProps={animatedHatchProps}
        />
      ) : null}
    </>
  );
}

/**
 * Native react-native-svg progress & stacked distribution bar with crisp 45° diagonal
 * hatched overlay, rounded subtle track, and Reanimated 4 motion respecting `useReducedMotion()`.
 */
export function HatchedBar({
  value = 0,
  max = 100,
  tone = 'primary',
  segments,
  height = 10,
  radius,
  hatched = true,
  showTrack = true,
  durationMs = 480,
  style,
  accessibilityLabel,
}: HatchedBarProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion() ?? false;
  const svgPalette = theme.mode === 'dark' ? DarkTheme : LightTheme;

  const rawId = useId();
  const safeId = useMemo(() => rawId.replace(/[^a-zA-Z0-9_-]/g, ''), [rawId]);
  const [measuredWidth, setMeasuredWidth] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 0 && nextW !== measuredWidth) {
      setMeasuredWidth(nextW);
    }
  };

  const cornerRadius = radius ?? Math.min(height / 2, 8);
  const clipId = `hb-clip-${safeId}`;
  const hatchPatternId = `hb-hatch-${safeId}`;

  const normalizedSegments = useMemo(() => {
    if (segments && segments.length > 0) {
      const positive = segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
      const sum = positive.reduce((acc, s) => acc + s.value, 0);
      const denom = Math.max(max, sum, 1);
      let cursor = 0;
      return positive.map((seg, idx) => {
        const ratio = Math.min(1 - cursor, Math.max(0, seg.value / denom));
        const startRatio = cursor;
        cursor += ratio;
        return {
          key: seg.id ?? `seg-${idx}`,
          startRatio,
          ratio,
          tone: seg.tone,
          hatched: seg.hatched ?? hatched,
        };
      });
    }

    const safeMax = max > 0 ? max : 100;
    const ratio = Math.min(1, Math.max(0, value / safeMax));
    return [
      {
        key: 'single',
        startRatio: 0,
        ratio,
        tone,
        hatched,
      },
    ];
  }, [segments, value, max, tone, hatched]);

  const stripeColor = svgPalette.bgSurface;
  const trackColor = svgPalette.bgSurfaceAlt;
  const trackBorder = svgPalette.borderSubtle;

  return (
    <View
      onLayout={handleLayout}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={
        segments && segments.length > 0
          ? undefined
          : { min: 0, max: max > 0 ? max : 100, now: Math.max(0, Math.min(max, value)) }
      }
      style={[styles.container, { height }, style]}
    >
      {measuredWidth > 0 ? (
        <Svg width={measuredWidth} height={height}>
          <Defs>
            <ClipPath id={clipId}>
              <Rect
                x={0}
                y={0}
                width={measuredWidth}
                height={height}
                rx={cornerRadius}
                ry={cornerRadius}
              />
            </ClipPath>
            <Pattern
              id={hatchPatternId}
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
                stroke={stripeColor}
                strokeWidth={2}
                strokeOpacity={theme.mode === 'dark' ? 0.24 : 0.34}
              />
            </Pattern>
          </Defs>

          {showTrack ? (
            <Rect
              x={0.5}
              y={0.5}
              width={Math.max(0, measuredWidth - 1)}
              height={Math.max(0, height - 1)}
              rx={cornerRadius}
              ry={cornerRadius}
              fill={trackColor}
              stroke={trackBorder}
              strokeWidth={1}
            />
          ) : null}

          <G clipPath={`url(#${clipId})`}>
            {normalizedSegments.map((seg, idx) => {
              const targetX = seg.startRatio * measuredWidth;
              const targetWidth = seg.ratio * measuredWidth;
              const isMulti = normalizedSegments.length > 1;
              const gap = isMulti && idx < normalizedSegments.length - 1 ? 1.5 : 0;
              return (
                <AnimatedHatchedSegment
                  key={seg.key}
                  index={idx}
                  targetX={targetX}
                  targetWidth={targetWidth}
                  height={height}
                  fill={resolveHatchedToneColor(seg.tone, svgPalette)}
                  patternId={seg.hatched ? hatchPatternId : null}
                  reducedMotion={reducedMotion}
                  durationMs={durationMs}
                  gap={gap}
                />
              );
            })}
          </G>
        </Svg>
      ) : (
        <View
          style={[
            styles.trackFallback,
            {
              height,
              borderRadius: cornerRadius,
              backgroundColor: theme.bgSurfaceAlt,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    minWidth: 0,
    overflow: 'hidden',
  },
  trackFallback: {
    width: '100%',
    borderCurve: 'continuous',
  },
});
