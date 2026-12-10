import React, { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle, LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { IOS26_MOTION, triggerLiquidStretch } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

export interface SegmentOption<T extends string = string> {
  key: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  scrollable?: boolean;
}

interface BoxRect {
  x: number;
  width: number;
}

/**
 * iOS 26 Liquid Glass Sliding-Capsule SegmentedControl:
 * Measures each segment box via `onLayout` and glides an Obsidian Noir liquid pill
 * with spring physics + subtle horizontal stretch pulse (`scaleX: 1 → 1.10 → 1`).
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  scrollable = false,
}: SegmentedControlProps<T>) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const glassPill = getLiquidGlassStyle(theme, 'pill');

  const [rects, setRects] = useState<Record<string, BoxRect>>({});
  const hasInitialized = useRef(false);

  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const stretch = useSharedValue(0);

  const activeRect = rects[value];

  useEffect(() => {
    if (!activeRect || activeRect.width <= 0) return;
    if (!hasInitialized.current || reducedMotion) {
      hasInitialized.current = true;
      pillX.set(activeRect.x);
      pillW.set(activeRect.width);
      return;
    }
    pillX.set(withSpring(activeRect.x, IOS26_MOTION.pillSpring));
    pillW.set(withSpring(activeRect.width, IOS26_MOTION.pillSpring));
    triggerLiquidStretch(stretch, reducedMotion);
  }, [activeRect, pillW, pillX, reducedMotion, stretch]);

  const indicatorStyle = useAnimatedStyle(() => {
    const s = stretch.get();
    const scaleX = interpolate(s, [0, 1], [1, 1.08]);
    const scaleY = interpolate(s, [0, 1], [1, 1.03]);
    return {
      transform: [{ translateX: pillX.get() }, { scaleX }, { scaleY }],
      width: pillW.get(),
      opacity: pillW.get() > 0 ? 1 : 0,
    };
  });

  const handleSegmentLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setRects((prev) => {
      const existing = prev[key];
      if (existing && Math.abs(existing.x - x) < 0.5 && Math.abs(existing.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [key]: { x, width } };
    });
  };

  const indicator = (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.slidingPill,
        { backgroundColor: theme.brandPrimary },
        indicatorStyle,
      ]}
    />
  );

  const content = options.map((opt) => {
    const active = opt.key === value;
    const text =
      typeof opt.count === 'number' && opt.count > 0 ? `${opt.label} (${opt.count})` : opt.label;
    return (
      <Pressable
        key={opt.key}
        onLayout={handleSegmentLayout(opt.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          if (!active) {
            void impactLight();
            onChange(opt.key);
          }
        }}
        style={[
          styles.segment,
          !scrollable && styles.flexSegment,
          // Instant fallback before first onLayout measurement completes
          active && !activeRect ? { backgroundColor: theme.brandPrimary } : undefined,
        ]}
      >
        <AppText
          variant="captionSemiBold"
          color={active ? theme.textOnBrand : theme.textSecondary}
          numberOfLines={1}
        >
          {text}
        </AppText>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.trackScroll, glassPill]}
      >
        {indicator}
        {content}
      </ScrollView>
    );
  }

  return (
    <LiquidGlassSurface variant="pill" glassEffectStyle="regular" isInteractive style={styles.track}>
      {indicator}
      {content}
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.full,
    gap: 4,
    position: 'relative',
  },
  trackScroll: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.full,
    gap: 4,
    minWidth: '100%',
    position: 'relative',
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    top: 4,
    bottom: 4,
    borderRadius: Radius.full,
    zIndex: 0,
  },
  segment: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  flexSegment: {
    flex: 1,
  },
});
