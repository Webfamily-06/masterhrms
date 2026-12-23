import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type ColorValue,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  type PressableProps,
  type ScrollViewProps,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText, type TextVariant } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme, Radius, Typography } from '@/theme/tokens';
import { impactLight, impactMedium, notifyError, notifySuccess } from '@/utils/haptics';

/* ═══════════════════════════════════════════════════════════════════════════
 * 0. Global Motion Stores & Presets (All 8 Native iOS 26 Motion Craft Pillars)
 * ═══════════════════════════════════════════════════════════════════════════ */

interface ScrollMotionState {
  dockMinimized: boolean;
  setDockMinimized: (minimized: boolean) => void;
}

export const useScrollMotionStore = create<ScrollMotionState>((set) => ({
  dockMinimized: false,
  setDockMinimized: (dockMinimized) =>
    set((prev) => (prev.dockMinimized === dockMinimized ? prev : { dockMinimized })),
}));

export interface SharedElementSnapshot {
  tag: string;
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius?: number;
  timestamp: number;
}

interface SharedTransitionState {
  active: SharedElementSnapshot | null;
  capture: (snapshot: SharedElementSnapshot) => void;
  consume: (tag: string) => SharedElementSnapshot | null;
  clear: () => void;
}

export const useSharedTransitionStore = create<SharedTransitionState>((set, get) => ({
  active: null,
  capture: (snapshot) => set({ active: snapshot }),
  consume: (tag) => {
    const current = get().active;
    if (!current || current.tag !== tag) return null;
    if (Date.now() - current.timestamp > 2000) {
      set({ active: null });
      return null;
    }
    set({ active: null });
    return current;
  },
  clear: () => set({ active: null }),
}));

/**
 * Shared iOS 26 spring & timing presets:
 * - Stagger strictly within 30–50ms (40ms step)
 * - Exit animations noticeably faster than enter (150ms out vs 280ms in)
 */
export const IOS26_MOTION = {
  pressDownDuration: 90,
  pressScale: 0.962,
  enterDuration: 700,
  attentionRevealDuration: 700,
  easeOutCurve: Easing.bezier(0.16, 1, 0.3, 1),
  exitDuration: 220,
  reducedDuration: 140,
  pressSpring: { damping: 16, stiffness: 380, mass: 0.75 },
  pillSpring: { damping: 20, stiffness: 310, mass: 0.8 },
  sheetSpring: { damping: 22, stiffness: 280, mass: 0.85 },
  revealSpring: { damping: 22, stiffness: 260, mass: 0.88 },
  sharedSpring: { damping: 24, stiffness: 270, mass: 0.82 },
  digitSpring: { damping: 20, stiffness: 220, mass: 0.85 },
  toggleSpring: { damping: 17, stiffness: 340, mass: 0.72 },
  staggerStepMs: 40,
  maxStaggerIndex: 8,
} as const;

/* ═══════════════════════════════════════════════════════════════════════════
 * 8. REDUCED MOTION — Unified motion config hook (swaps big moves for fades)
 * ═══════════════════════════════════════════════════════════════════════════ */

export function useMotionConfig() {
  const reduced = Boolean(useReducedMotion());
  return useMemo(
    () => ({
      reduced,
      enterDuration: reduced ? IOS26_MOTION.reducedDuration : IOS26_MOTION.enterDuration,
      exitDuration: reduced ? 100 : IOS26_MOTION.exitDuration,
      staggerMs: reduced ? 0 : IOS26_MOTION.staggerStepMs,
      layoutTransition: reduced
        ? undefined
        : LinearTransition.springify().damping(22).stiffness(280),
    }),
    [reduced]
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/* ═══════════════════════════════════════════════════════════════════════════
 * 1. SHARED ELEMENT — Tapped item grows smoothly into the destination screen
 * ═══════════════════════════════════════════════════════════════════════════ */

interface SharedElementSourceProps {
  tag: string;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  disabled?: boolean;
  haptic?: boolean;
  pressScale?: number;
  testID?: string;
  accessibilityLabel?: string;
  children: React.ReactNode;
}

export function SharedElementSource({
  tag,
  borderRadius = Radius.lg,
  style,
  onPress,
  disabled,
  haptic = true,
  pressScale = 0.972,
  testID,
  accessibilityLabel,
  children,
}: SharedElementSourceProps) {
  const capture = useSharedTransitionStore((s) => s.capture);
  const hostRef = useRef<React.ComponentRef<typeof View>>(null);

  const handlePress = useCallback(() => {
    if (disabled) return;
    const node = hostRef.current as unknown as {
      measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
    } | null;

    if (Platform.OS === 'web' && node && typeof node.getBoundingClientRect === 'function') {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        capture({
          tag,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
          borderRadius,
          timestamp: Date.now(),
        });
      }
      onPress?.();
      return;
    }

    if (node && typeof node.measureInWindow === 'function') {
      let called = false;
      node.measureInWindow((x, y, width, height) => {
        if (called) return;
        called = true;
        if (width > 0 && height > 0) {
          capture({ tag, x, y, width, height, borderRadius, timestamp: Date.now() });
        }
        onPress?.();
      });
      return;
    }

    onPress?.();
  }, [borderRadius, capture, disabled, onPress, tag]);

  return (
    <View ref={hostRef} collapsable={false}>
      <SpringPressable
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        haptic={haptic}
        pressScale={pressScale}
        onPress={handlePress}
        style={style}
      >
        {children}
      </SpringPressable>
    </View>
  );
}

interface SharedElementDestinationProps {
  tag: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Destination counterpart to `SharedElementSource`.
 * Springs seamlessly from the tapped card's screen bounds into its final hero geometry.
 * Automatically swaps spatial growth for a 140ms fade when Reduce Motion is enabled.
 */
export function SharedElementDestination({ tag, style, children }: SharedElementDestinationProps) {
  const reducedMotion = useReducedMotion();
  const consume = useSharedTransitionStore((s) => s.consume);
  const hostRef = useRef<React.ComponentRef<typeof View>>(null);
  const animatedOnceRef = useRef(false);

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const opacity = useSharedValue(reducedMotion ? 0.01 : 1);

  const runTransition = useCallback(
    (destX: number, destY: number, destW: number, destH: number) => {
      if (animatedOnceRef.current) return;
      animatedOnceRef.current = true;
      const snap = consume(tag);

      if (reducedMotion) {
        opacity.set(0.01);
        opacity.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
        return;
      }

      if (!snap || destW <= 0 || destH <= 0) {
        // Gentle hero entrance even if navigated via deep link
        ty.set(10);
        sx.set(0.975);
        sy.set(0.975);
        opacity.set(0.01);
        ty.set(withSpring(0, IOS26_MOTION.sharedSpring));
        sx.set(withSpring(1, IOS26_MOTION.sharedSpring));
        sy.set(withSpring(1, IOS26_MOTION.sharedSpring));
        opacity.set(withTiming(1, { duration: IOS26_MOTION.enterDuration }));
        return;
      }

      const srcCx = snap.x + snap.width / 2;
      const srcCy = snap.y + snap.height / 2;
      const dstCx = destX + destW / 2;
      const dstCy = destY + destH / 2;
      const clampedSx = Math.max(0.42, Math.min(1.35, snap.width / destW));
      const clampedSy = Math.max(0.32, Math.min(1.35, snap.height / destH));

      tx.set(Math.max(-240, Math.min(240, srcCx - dstCx)));
      ty.set(Math.max(-360, Math.min(360, srcCy - dstCy)));
      sx.set(clampedSx);
      sy.set(clampedSy);

      tx.set(withSpring(0, IOS26_MOTION.sharedSpring));
      ty.set(withSpring(0, IOS26_MOTION.sharedSpring));
      sx.set(withSpring(1, IOS26_MOTION.sharedSpring));
      sy.set(withSpring(1, IOS26_MOTION.sharedSpring));
    },
    [consume, opacity, reducedMotion, sx, sy, tag, tx, ty]
  );

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (animatedOnceRef.current) return;
      const { width, height } = e.nativeEvent.layout;
      const node = hostRef.current as unknown as {
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
        getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
      } | null;

      if (Platform.OS === 'web' && node && typeof node.getBoundingClientRect === 'function') {
        const rect = node.getBoundingClientRect();
        runTransition(rect.left, rect.top, rect.width || width, rect.height || height);
        return;
      }
      if (node && typeof node.measureInWindow === 'function') {
        node.measureInWindow((x, y, w, h) => {
          runTransition(x, y, w || width, h || height);
        });
        return;
      }
      runTransition(0, 0, width, height);
    },
    [runTransition]
  );

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: tx.get() },
      { translateY: ty.get() },
      { scaleX: sx.get() },
      { scaleY: sy.get() },
    ],
  }));

  return (
    <View ref={hostRef} collapsable={false} onLayout={handleLayout}>
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </View>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 2. SPRING — Physics for pressables, toggles, drags & sheets
 * ═══════════════════════════════════════════════════════════════════════════ */

interface SpringPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  pressScale?: number;
  haptic?: boolean;
  glassSheen?: boolean;
  children: React.ReactNode;
}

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

interface SpringToggleProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * Tactile iOS 26 Spring Switch with elastic thumb squish, track color interpolation & haptics.
 */
export function SpringToggle({
  value,
  onValueChange,
  disabled = false,
  testID,
  accessibilityLabel,
}: SpringToggleProps) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);
  const squish = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(withTiming(value ? 1 : 0, { duration: 120 }));
      return;
    }
    progress.set(withSpring(value ? 1 : 0, IOS26_MOTION.toggleSpring));
    squish.set(
      withSequence(
        withTiming(1.16, { duration: 75, easing: Easing.out(Easing.quad) }),
        withSpring(1, IOS26_MOTION.toggleSpring)
      )
    );
  }, [progress, reducedMotion, squish, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.get(),
      [0, 1],
      [resolved.border, resolved.brandPrimary]
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.get() * 20 },
      { scaleX: squish.get() },
    ],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        if (disabled) return;
        impactLight();
        onValueChange(!value);
      }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[styles.toggleTrack, trackStyle]}>
        <Animated.View
          style={[
            styles.toggleThumb,
            { backgroundColor: resolved.textOnBrand },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

interface SpringSheetContainerProps {
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Spring-physics draggable sheet handle wrapper using Gesture.Pan() + spring snap-back.
 */
export function SpringSheetContainer({ onDismiss, style, children }: SpringSheetContainerProps) {
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(0);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          if (e.translationY > 0) {
            translateY.set(e.translationY);
          } else {
            // Rubber-band resistance upward
            translateY.set(e.translationY * 0.18);
          }
        })
        .onEnd((e) => {
          if (onDismiss && (e.translationY > 96 || e.velocityY > 750)) {
            translateY.set(
              withTiming(
                320,
                { duration: IOS26_MOTION.exitDuration, easing: Easing.in(Easing.cubic) },
                (finished) => {
                  if (finished) {
                    scheduleOnRN(onDismiss);
                  }
                }
              )
            );
            return;
          }
          translateY.set(
            reducedMotion
              ? withTiming(0, { duration: IOS26_MOTION.reducedDuration })
              : withSpring(0, IOS26_MOTION.sheetSpring)
          );
        }),
    [onDismiss, reducedMotion, translateY]
  );

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </GestureDetector>
  );
}

interface SpringDraggableCardProps {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Tactile spring-draggable card (ideal for board items, approval triage, and swipe actions).
 */
export function SpringDraggableCard({
  onSwipeLeft,
  onSwipeRight,
  style,
  children,
}: SpringDraggableCardProps) {
  const reducedMotion = useReducedMotion();
  const tx = useSharedValue(0);
  const scale = useSharedValue(1);

  const fireRight = useCallback(() => {
    impactMedium();
    onSwipeRight?.();
  }, [onSwipeRight]);

  const fireLeft = useCallback(() => {
    impactMedium();
    onSwipeLeft?.();
  }, [onSwipeLeft]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-16, 16])
        .onBegin(() => {
          if (!reducedMotion) {
            scale.set(withSpring(1.02, IOS26_MOTION.pressSpring));
          }
        })
        .onUpdate((e) => {
          tx.set(Math.max(-110, Math.min(110, e.translationX)));
        })
        .onEnd((e) => {
          scale.set(withSpring(1, IOS26_MOTION.pressSpring));
          if (e.translationX > 72 && onSwipeRight) {
            scheduleOnRN(fireRight);
          } else if (e.translationX < -72 && onSwipeLeft) {
            scheduleOnRN(fireLeft);
          }
          tx.set(
            reducedMotion
              ? withTiming(0, { duration: 120 })
              : withSpring(0, IOS26_MOTION.pressSpring)
          );
        })
        .onFinalize(() => {
          scale.set(withSpring(1, IOS26_MOTION.pressSpring));
        }),
    [fireLeft, fireRight, onSwipeLeft, onSwipeRight, reducedMotion, scale, tx]
  );

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </GestureDetector>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 3. MORPH — Shape smoothly morphs into next state (Button & Segmented Pill)
 * ═══════════════════════════════════════════════════════════════════════════ */

export type MorphButtonState = 'idle' | 'loading' | 'success' | 'error';

interface MorphActionButtonProps {
  state: MorphButtonState;
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  icon?: AppSymbolName;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Stateful Morph Button: smoothly transforms pill color, radius, scale & icon
 * across idle → loading → success (emerald checkmark) / error with haptics.
 */
export function MorphActionButton({
  state,
  idleLabel,
  loadingLabel = 'Working…',
  successLabel = 'Done',
  errorLabel = 'Retry',
  icon,
  onPress,
  disabled,
  testID,
  style,
}: MorphActionButtonProps) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const reducedMotion = useReducedMotion();
  const stateIndex = useSharedValue(0);
  const pulse = useSharedValue(1);
  const prevStateRef = useRef<MorphButtonState>(state);

  useEffect(() => {
    const target = state === 'success' ? 1 : state === 'error' ? 2 : 0;
    if (reducedMotion) {
      stateIndex.set(withTiming(target, { duration: 140 }));
    } else {
      stateIndex.set(withSpring(target, IOS26_MOTION.pillSpring));
      if (prevStateRef.current !== state) {
        pulse.set(
          withSequence(
            withTiming(0.95, { duration: 85 }),
            withSpring(1, IOS26_MOTION.pressSpring)
          )
        );
      }
    }
    if (prevStateRef.current !== state) {
      if (state === 'success') notifySuccess();
      if (state === 'error') notifyError();
      prevStateRef.current = state;
    }
  }, [pulse, reducedMotion, state, stateIndex]);

  const morphStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      stateIndex.get(),
      [0, 1, 2],
      [resolved.brandPrimary, resolved.success, resolved.danger]
    ),
    transform: [{ scale: pulse.get() }],
  }));

  const label =
    state === 'loading'
      ? loadingLabel
      : state === 'success'
        ? successLabel
        : state === 'error'
          ? errorLabel
          : idleLabel;

  return (
    <SpringPressable
      testID={testID}
      disabled={disabled || state === 'loading'}
      onPress={onPress}
      style={[styles.morphBtnWrap, style]}
    >
      <Animated.View style={[styles.morphBtnInner, morphStyle]}>
        {state === 'loading' ? (
          <ActivityIndicator size="small" color={resolved.textOnBrand} />
        ) : state === 'success' ? (
          <AppSymbol name="checkmark.circle" filled size={17} color={resolved.textOnBrand} />
        ) : state === 'error' ? (
          <AppSymbol name="exclamationmark.circle" filled size={17} color={resolved.textOnBrand} />
        ) : icon ? (
          <AppSymbol name={icon} size={16} color={resolved.textOnBrand} />
        ) : null}
        <AppText variant="bodySemiBold" color={resolved.textOnBrand} numberOfLines={1}>
          {label}
        </AppText>
      </Animated.View>
    </SpringPressable>
  );
}

export interface MorphSegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: AppSymbolName;
}

interface MorphSegmentedControlProps<T extends string = string> {
  options: readonly MorphSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Spring-morphing segmented control: active glass capsule slides and morphs width smoothly
 * between segments without snapping.
 */
export function MorphSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  style,
  testID,
}: MorphSegmentedControlProps<T>) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [containerWidth, setContainerWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const segWidth = options.length > 0 && containerWidth > 0 ? (containerWidth - 8) / options.length : 0;
  const pillX = useSharedValue(0);

  useEffect(() => {
    if (segWidth <= 0) return;
    const target = selectedIndex * segWidth;
    if (reducedMotion) {
      pillX.set(withTiming(target, { duration: 120 }));
    } else {
      pillX.set(withSpring(target, IOS26_MOTION.pillSpring));
    }
  }, [pillX, reducedMotion, segWidth, selectedIndex]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
  }));

  return (
    <View
      testID={testID}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      style={[
        styles.morphSegTrack,
        { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
        style,
      ]}
    >
      {segWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.morphSegPill,
            {
              width: segWidth,
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
            pillStyle,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                impactLight();
                onChange(opt.value);
              }
            }}
            style={styles.morphSegTab}
          >
            {opt.icon ? (
              <AppSymbol
                name={opt.icon}
                size={14}
                filled={active}
                color={active ? theme.brandPrimary : theme.textMuted}
              />
            ) : null}
            <AppText
              variant="captionSemiBold"
              color={active ? theme.textPrimary : theme.textMuted}
              numberOfLines={1}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 4. STAGGER (30–50ms = 40ms step) & 5. LAYOUT ANIMATION
 * ═══════════════════════════════════════════════════════════════════════════ */

interface StaggerRevealProps {
  index?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  layout?: boolean;
  children: React.ReactNode;
}

/**
 * Deterministic iOS 26 Staggered Section / Card Entrance (40ms cascade step).
 * Driven via `useSharedValue` for 100% reliability on Web, iOS & Android.
 * Swaps spatial translation for gentle opacity fade when Reduce Motion is enabled.
 */
export function StaggerReveal({
  index = 0,
  distance = 14,
  style,
  layout = false,
  children,
}: StaggerRevealProps) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    const delay = Math.min(index, IOS26_MOTION.maxStaggerIndex) * IOS26_MOTION.staggerStepMs;
    progress.set(withDelay(delay, withSpring(1, IOS26_MOTION.revealSpring)));
  }, [index, progress, reducedMotion]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (reducedMotion) {
      return { opacity: 0.05 + p * 0.95 };
    }
    return {
      opacity: 0.05 + p * 0.95,
      transform: [{ translateY: (1 - p) * distance }, { scale: 0.978 + p * 0.022 }],
    };
  });

  return (
    <Animated.View
      layout={layout && !reducedMotion ? LinearTransition.springify().damping(22).stiffness(280) : undefined}
      style={[style, animStyle]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Smooth spring layout container: slides sibling items into place when lists expand,
 * filter, reorder, or delete instead of abruptly jumping.
 */
export function MotionLayoutView({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      layout={reducedMotion ? undefined : LinearTransition.springify().damping(22).stiffness(280)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 6. ROLLING NUMBERS — Vertical 0–9 digit drums roll smoothly to new values
 * ═══════════════════════════════════════════════════════════════════════════ */

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

function DigitReel({
  digit,
  lineHeight,
  textStyle,
  color,
  reducedMotion,
}: {
  digit: number;
  lineHeight: number;
  textStyle: (typeof Typography)[TextVariant];
  color: ColorValue;
  reducedMotion: boolean;
}) {
  const translateY = useSharedValue(-digit * lineHeight);

  useEffect(() => {
    const target = -digit * lineHeight;
    if (reducedMotion) {
      translateY.set(target);
      return;
    }
    translateY.set(withSpring(target, IOS26_MOTION.digitSpring));
  }, [digit, lineHeight, reducedMotion, translateY]);

  const reelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      <Animated.View style={reelStyle}>
        {DIGITS.map((d) => (
          <Text
            key={d}
            allowFontScaling={false}
            style={[
              textStyle,
              {
                height: lineHeight,
                lineHeight,
                color,
                fontVariant: ['tabular-nums'],
                textAlign: 'center',
              },
            ]}
          >
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

interface RollingNumberProps {
  /** Pre-formatted string such as "₹18,45,000" or "96.4%". */
  formatted?: string;
  /** Numeric value used when `formatted` is not provided. */
  value?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  variant?: TextVariant;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
}

/**
 * Native Rolling Number display: each digit 0–9 rides an independent vertical drum reel
 * that springs into the target digit while currency symbols (`₹`), Indian commas, and `%`
 * stay anchored. Swaps cleanly to fade-in under Reduce Motion.
 */
export function RollingNumber({
  formatted,
  value = 0,
  decimals = 0,
  prefix = '',
  suffix = '',
  variant = 'h1',
  color,
  style,
}: RollingNumberProps) {
  const theme = useAppTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const textColor = color ?? theme.textPrimary;
  const textStyle = Typography[variant] ?? Typography.h1;
  const lineHeight = textStyle.lineHeight;

  const safeVal = Number.isFinite(value) ? value : 0;
  const displayStr =
    formatted ??
    `${prefix}${decimals > 0 ? safeVal.toFixed(decimals) : Math.round(safeVal).toLocaleString('en-IN')}${suffix}`;

  if (reducedMotion) {
    return (
      <AppText variant={variant} color={textColor} tabular>
        {displayStr}
      </AppText>
    );
  }

  const chars = Array.from(displayStr);

  return (
    <View
      accessibilityLabel={displayStr}
      accessible
      style={[styles.rollingRow, { height: lineHeight }, style]}
    >
      {chars.map((char, idx) => {
        const code = char.charCodeAt(0) - 48;
        if (code >= 0 && code <= 9) {
          return (
            <DigitReel
              key={`d-${chars.length - idx}`}
              digit={code}
              lineHeight={lineHeight}
              textStyle={textStyle}
              color={textColor}
              reducedMotion={reducedMotion}
            />
          );
        }
        return (
          <Text
            key={`s-${idx}-${char}`}
            allowFontScaling={false}
            style={[
              textStyle,
              {
                height: lineHeight,
                lineHeight,
                color: textColor,
                fontVariant: ['tabular-nums'],
              },
            ]}
          >
            {char}
          </Text>
        );
      })}
    </View>
  );
}

/**
 * Backward-compatible KPI AnimatedCounter powered by `RollingNumber` digit drums.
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
  return (
    <RollingNumber
      value={value}
      decimals={decimals}
      prefix={prefix}
      suffix={suffix}
      variant={variant}
      color={color}
    />
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 7. EXIT ANIMATION — Animate out too, noticeably faster than in (150ms vs 280ms)
 * ═══════════════════════════════════════════════════════════════════════════ */

interface MotionPresenceProps {
  visible: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Enter/Exit presence wrapper where exit (150ms ease-in) is faster than enter (280ms spring/ease-out).
 * Swaps scale/translation for calm opacity fades when Reduce Motion is enabled.
 */
export function MotionPresence({ visible, style, children }: MotionPresenceProps) {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reducedMotion) {
        progress.set(withTiming(1, { duration: IOS26_MOTION.reducedDuration }));
      } else {
        progress.set(
          withTiming(1, {
            duration: IOS26_MOTION.enterDuration,
            easing: Easing.out(Easing.cubic),
          })
        );
      }
      return;
    }

    const outDuration = reducedMotion ? 100 : IOS26_MOTION.exitDuration;
    progress.set(
      withTiming(
        0,
        { duration: outDuration, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) {
            scheduleOnRN(setMounted, false);
          }
        }
      )
    );
  }, [progress, reducedMotion, visible]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (reducedMotion) {
      return { opacity: p };
    }
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * -6 }, { scale: 0.965 + p * 0.035 }],
    };
  });

  if (!mounted) return null;

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Scroll-Choreographed LiquidScrollView & Liquid Stretch Pulse
 * ═══════════════════════════════════════════════════════════════════════════ */

interface LiquidScrollViewProps extends ScrollViewProps {
  minimizeDockOnScroll?: boolean;
  scrollYShared?: { set: (v: number) => void; value: number };
}

export const LiquidScrollView = React.forwardRef<
  React.ComponentRef<typeof Animated.ScrollView>,
  LiquidScrollViewProps
>(function LiquidScrollView(
  {
    minimizeDockOnScroll = true,
    scrollYShared,
    onScroll,
    children,
    ...rest
  },
  ref
) {
  const setDockMinimized = useScrollMotionStore((s) => s.setDockMinimized);
  const lastYRef = useRef(0);
  const minimizedRef = useRef(false);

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
      ref={ref}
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
});

export function triggerLiquidStretch(
  stretch: { set: (val: number) => void },
  reducedMotion: boolean
) {
  if (reducedMotion) return;
  stretch.set(
    withSequence(
      withTiming(1, { duration: 100, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
    )
  );
}

const styles = StyleSheet.create({
  toggleTrack: {
    width: 50,
    height: 30,
    borderRadius: Radius.full,
    padding: 3,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
  },
  morphBtnWrap: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  morphBtnInner: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  morphSegTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md + 2,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    position: 'relative',
  },
  morphSegPill: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: Radius.md - 2,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  morphSegTab: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    zIndex: 1,
  },
  rollingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
});
