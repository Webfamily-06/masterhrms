import React from 'react';
import { ColorValue, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme } from '@/theme/tokens';

interface CircularProgressProps {
  size?: number;
  strokeWidth?: number;
  progress: number; // 0 to 1
  color?: ColorValue;
  children?: React.ReactNode;
}

export function CircularProgress({
  size = 148,
  strokeWidth = 10,
  progress,
  color,
  children,
}: CircularProgressProps) {
  const theme = useAppTheme();
  const fallbackPalette = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const resolvedTrack = typeof theme.bgSurfaceAlt === 'string' ? theme.bgSurfaceAlt : fallbackPalette.bgSurfaceAlt;
  const resolvedStroke =
    typeof color === 'string'
      ? color
      : typeof theme.brandPrimary === 'string'
        ? theme.brandPrimary
        : fallbackPalette.brandPrimary;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const strokeDashoffset = circumference * (1 - clamped);

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={resolvedTrack}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={resolvedStroke}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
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
