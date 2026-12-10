import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  type PressableProps,
  type ScrollViewProps,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { create } from 'zustand';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { impactLight } from '@/utils/haptics';

/**
 * Global lightweight scroll-driven dock & parallax signal (iOS 26 minimize-on-scroll-down).
 * Keeps the floating LiquidGlassTabBar synchronized with every scrollable screen without prop drilling.
 */
interface ScrollMotionState {
  dockMinimized: boolean;
  setDockMinimized: (minimized: boolean) => void;
}

export const useScrollMotionStore = create<ScrollMotionState>((set) => ({
  dockMinimized: false,
  setDockMinimized: (dockMinimized) =>
    set((prev) => (prev.dockMinimized === dockMinimized ? prev : { dockMinimized })),
}));

/**
 * Shared iOS 26 spring & timing presets matching `.reanimate/ios26-app-motion/spec.md`.
 */
export const IOS26_MOTION = {
  pressDownDuration: 90,
  pressScale: 0.962,
  pressSpring: { damping: 16, stiffness: 380, mass: 0.75 },
  pillSpring: { damping: 20, stiffness: 300, mass: 0.82 },
  sheetSpring: { damping: 22, stiffness: 280, mass: 0.85 },
  revealSpring: { damping: 22, stiffness: 260, mass: 0.88 },
  staggerStepMs: 42,
  maxStaggerIndex: 6,
} as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SpringPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Scale value while pressed (default 0.962). */
  pressScale?: number;
  /** Whether to fire subtle haptic feedback on press (default true). */
  haptic?: boolean;
  /** Subtle glass sheen flash overlay on press (default true). */
  glassSheen?: boolean;
  children: React.ReactNode;
}

/**
 * iOS 26 Tactile Spring Pressable:
 * Smooth press compression, specular glass press highlight, and elastic spring release.
 */
export function SpringPressable({
  style,
  pressScale = IOS26_MOTION.pressScale,
  haptic = true,
  glassSheen = true,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: SpringPressableProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const sheen = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.get(),
  }));

  const handlePressIn: PressableProps['onPressIn'] = (e) => {
    onPressIn?.(e);
    if (disabled) return;
    if (!reducedMotion) {
      scale.set(
        withTiming(pressScale, {
          duration: IOS26_MOTION.pressDownDuration,
          easing: Easing.out(Easing.cubic),
        })
      );
      if (glassSheen) {
        sheen.set(withTiming(1, { duration: 90 }));
      }
    }
  };

  const handlePressOut: PressableProps['onPressOut'] = (e) => {
    onPressOut?.(e);
    if (!reducedMotion) {
      scale.set(withSpring(1, IOS26_MOTION.pressSpring));
      if (glassSheen) {
        sheen.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) }));
      }
    }
  };

  const handlePress: PressableProps['onPress'] = (e) => {
    if (disabled) return;
    if (haptic) void impactLight();
    onPress?.(e);
  };

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[style, animStyle]}
      {...rest}
    >
      {children}
      {glassSheen ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor:
                theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.34)',
            },
            sheenStyle,
          ]}
        />
      ) : null}
    </AnimatedPressable>
  );
}

interface StaggerRevealProps {
  index?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Deterministic iOS 26 Staggered Section / Card Entrance.
 * Driven via `useSharedValue` (never RN Web `entering` CSS keyframes) so it is 100% reliable on Web, iOS & Android.
 */
export function StaggerReveal({
  index = 0,
  distance = 14,
  style,
  children,
}: StaggerRevealProps) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    const delay = Math.min(index, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs;
    progress.set(
      withDelay(
        delay,
        withSpring(1, IOS26_MOTION.revealSpring)
      )
    );
  }, [index, progress, reducedMotion]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: 0.05 + p * 0.95,
      transform: [
        { translateY: (1 - p) * distance },
        { scale: 0.975 + p * 0.025 },
      ],
    };
  });

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

interface LiquidScrollViewProps extends ScrollViewProps {
  /** Automatically tuck/minimize bottom Liquid Glass dock when scrolling down (default true). */
  minimizeDockOnScroll?: boolean;
  /** Optional shared value receiving live scrollY for parallax headers. */
  scrollYShared?: { set: (v: number) => void; value: number };
}

/**
 * iOS 26 Scroll-Choreographed ScrollView:
 * - Drives bottom dock minimize-on-scroll-down and instant restore on scroll-up
 * - Feeds scrollY for parallax hero headers cleanly on native UI thread & web
 */
export function LiquidScrollView({
  minimizeDockOnScroll = true,
  scrollYShared,
  onScroll,
  children,
  ...rest
}: LiquidScrollViewProps) {
  const setDockMinimized = useScrollMotionStore((s) => s.setDockMinimized);
  const lastYRef = useRef(0);
  const minimizedRef = useRef(false);

  // Always restore dock when leaving or mounting screen
  useEffect(() => {
    setDockMinimized(false);
    return () => {
      setDockMinimized(false);
    };
  }, [setDockMinimized]);

  const handleScrollMetrics = useCallback(
    (y: number) => {
      if (scrollYShared) {
        scrollYShared.set(y);
      }
      if (!minimizeDockOnScroll) return;
      const delta = y - lastYRef.current;
      lastYRef.current = y;
      if (y <= 24) {
        if (minimizedRef.current) {
          minimizedRef.current = false;
          setDockMinimized(false);
        }
        return;
      }
      if (delta > 8 && !minimizedRef.current) {
        minimizedRef.current = true;
        setDockMinimized(true);
      } else if (delta < -6 && minimizedRef.current) {
        minimizedRef.current = false;
        setDockMinimized(false);
      }
    },
    [minimizeDockOnScroll, scrollYShared, setDockMinimized]
  );

  return (
    <Animated.ScrollView
      scrollEventThrottle={16}
      onScroll={(e) => {
        handleScrollMetrics(e.nativeEvent.contentOffset.y);
        onScroll?.(e);
      }}
      onScrollEndDrag={(e) => {
        handleScrollMetrics(e.nativeEvent.contentOffset.y);
        rest.onScrollEndDrag?.(e);
      }}
      {...rest}
    >
      {children}
    </Animated.ScrollView>
  );
}

/**
 * Smooth iOS 26 Animated Numeric Counter for KPI Cards.
 * Rolls from 0 → target over 420ms ease-out cubic; preserves prefix/suffix & decimals.
 */
export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  variant = 'h1',
  color,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  variant?: 'display' | 'h1' | 'h2' | 'h3' | 'bodySemiBold';
  color?: ReturnType<typeof useAppTheme>['textPrimary'];
}) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(reducedMotion ? safeTarget : 0);
  const prevTargetRef = useRef(reducedMotion ? safeTarget : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(safeTarget);
      prevTargetRef.current = safeTarget;
      return;
    }
    const startVal = prevTargetRef.current;
    prevTargetRef.current = safeTarget;
    if (startVal === safeTarget) {
      setDisplay(safeTarget);
      return;
    }

    const duration = 420;
    const startTime = Date.now();
    let rafId: number | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / duration);
      // Ease-out cubic: 1 - (1 - t)^3
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (safeTarget - startVal) * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, safeTarget]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : String(Math.round(display));

  return (
    <AppText variant={variant} color={color ?? theme.textPrimary} tabular>
      {`${prefix}${formatted}${suffix}`}
    </AppText>
  );
}

/**
 * Helper to trigger the signature iOS 26 liquid stretch pulse (scaleX 1 → 1.12 → 1) on a shared value.
 */
export function triggerLiquidStretch(stretch: { set: (val: number) => void }, reducedMotion: boolean) {
  if (reducedMotion) return;
  stretch.set(
    withSequence(
      withTiming(1, { duration: 100, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
    )
  );
}
