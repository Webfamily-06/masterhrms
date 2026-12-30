import React, { useEffect } from 'react';
import { ColorValue, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme } from '@/theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface CircularProgressProps {
  size?: number;
  strokeWidth?: number;
  /** Primary ring progress in [0, 1]. */
  progress: number;
  color?: ColorValue;
  trackColor?: ColorValue;
  /** Optional concentric inner ring progress in [0, 1] (e.g., break duration inside shift ring). */
  secondaryProgress?: number;
  secondaryColor?: ColorValue;
  /** Renders a crisp endpoint dot riding along the primary progress arc. */
  showThumbDot?: boolean;
  /** Animation sweep duration in ms (defaults to 650ms cubic-out). */
  durationMs?: number;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}

export function CircularProgress({
  size = 148,
  strokeWidth = 10,
  progress,
  color,
  trackColor,
  secondaryProgress,
  secondaryColor,
  showThumbDot = false,
  durationMs = 650,
  accessibilityLabel,
  children,
}: CircularProgressProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const fallbackPalette = theme.mode === 'dark' ? DarkTheme : LightTheme;

  const resolvedTrack =
    typeof trackColor === 'string'
      ? trackColor
      : typeof theme.bgSurfaceAlt === 'string'
        ? theme.bgSurfaceAlt
        : fallbackPalette.bgSurfaceAlt;
  const resolvedStroke =
    typeof color === 'string'
      ? color
      : typeof theme.brandPrimary === 'string'
        ? theme.brandPrimary
        : fallbackPalette.brandPrimary;
  const resolvedSecondaryStroke =
    typeof secondaryColor === 'string'
      ? secondaryColor
      : fallbackPalette.warning;

  const clamped = Math.max(0, Math.min(1, progress));
  const clampedSecondary =
    typeof secondaryProgress === 'number' ? Math.max(0, Math.min(1, secondaryProgress)) : null;

  const cx = size / 2;
  const cy = size / 2;
  const radius = (size - strokeWidth - (showThumbDot ? 6 : 0)) / 2;
  const circumference = 2 * Math.PI * radius;

  const innerGap = 6;
  const innerStrokeWidth = Math.max(5, Math.round(strokeWidth * 0.62));
  const innerRadius = Math.max(10, radius - strokeWidth / 2 - innerGap - innerStrokeWidth / 2);
  const innerCircumference = 2 * Math.PI * innerRadius;

  const animatedProgress = useSharedValue(reducedMotion ? clamped : 0);
  const animatedSecondary = useSharedValue(
    reducedMotion ? (clampedSecondary ?? 0) : 0
  );

  useEffect(() => {
    if (reducedMotion) {
      animatedProgress.set(clamped);
    } else {
      animatedProgress.set(
        withTiming(clamped, {
          duration: durationMs,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        })
      );
    }
  }, [animatedProgress, clamped, durationMs, reducedMotion]);

  useEffect(() => {
    if (clampedSecondary === null) return;
    if (reducedMotion) {
      animatedSecondary.set(clampedSecondary);
    } else {
      animatedSecondary.set(
        withTiming(clampedSecondary, {
          duration: durationMs,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        })
      );
    }
  }, [animatedSecondary, clampedSecondary, durationMs, reducedMotion]);

  const primaryCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.get()),
  }));

  const secondaryCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: innerCircumference * (1 - animatedSecondary.get()),
  }));

  const thumbProps = useAnimatedProps(() => {
    const angle = animatedProgress.get() * Math.PI * 2 - Math.PI / 2;
    return {
      cx: cx + radius * Math.cos(angle),
      cy: cy + radius * Math.sin(angle),
      opacity: animatedProgress.get() > 0.01 ? 1 : 0,
    };
  });

  const percentInt = Math.round(clamped * 100);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel || `Progress ${percentInt} percent`}
      accessibilityValue={{ min: 0, max: 100, now: percentInt }}
      style={[styles.wrap, { width: size, height: size }]}
    >
      <Svg width={size} height={size} style={styles.svg}>
        {/* Primary track */}
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={resolvedTrack}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Animated primary arc */}
        <AnimatedCircle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={resolvedStroke}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={primaryCircleProps}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${cx} ${cy})`}
        />

        {/* Optional concentric secondary ring */}
        {clampedSecondary !== null ? (
          <>
            <Circle
              cx={cx}
              cy={cy}
              r={innerRadius}
              stroke={resolvedTrack}
              strokeWidth={innerStrokeWidth}
              fill="none"
            />
            <AnimatedCircle
              cx={cx}
              cy={cy}
              r={innerRadius}
              stroke={resolvedSecondaryStroke}
              strokeWidth={innerStrokeWidth}
              strokeDasharray={`${innerCircumference} ${innerCircumference}`}
              animatedProps={secondaryCircleProps}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          </>
        ) : null}

        {/* Optional arc endpoint indicator */}
        {showThumbDot ? (
          <AnimatedCircle
            animatedProps={thumbProps}
            r={Math.max(4, strokeWidth * 0.52)}
            fill={fallbackPalette.bgSurface}
            stroke={resolvedStroke}
            strokeWidth={3}
          />
        ) : null}
      </Svg>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svg: {
    position: 'absolute',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
