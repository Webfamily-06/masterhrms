import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { IOS26_MOTION } from '@/components/ui/motion-primitives';
import { impactLight } from '@/utils/haptics';

export type SwipeTabItem<T extends string = string> = T | { key: T };

export interface SwipeTabViewProps<T extends string = string> {
  /** Ordered tab keys (or SegmentOption objects) matching the SegmentedControl on this view */
  tabs: readonly SwipeTabItem<T>[];
  /** Currently selected tab key */
  value: T;
  /** Invoked when a left/right horizontal swipe commits a tab switch */
  onChange: (next: T) => void;
  /** Disable horizontal swipe gesture (defaults to true when tabs.length > 1) */
  enabled?: boolean;
  /** Optional container style */
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Native 120fps horizontal left/right swipe switcher for in-page tabbed content.
 *
 * Ergonomics:
 * - `.activeOffsetX([-26, 26])` + `.failOffsetY([-14, 14])` guarantees vertical ScrollViews
 *   and FlatLists win immediately with zero scroll lag.
 * - Preserves native iOS left-edge swipe-back navigation when on the first tab (`startX < 26`).
 * - Applies tactile drag feedback + rubber-band resistance at first/last boundaries,
 *   triggers `impactLight()` haptic feedback, and glides incoming content with `IOS26_MOTION.pillSpring`.
 */
export function SwipeTabView<T extends string = string>({
  tabs,
  value,
  onChange,
  enabled = true,
  style,
  children,
}: SwipeTabViewProps<T>) {
  const reducedMotion = useReducedMotion();

  const tabKeys = useMemo<readonly T[]>(
    () => tabs.map((item) => (typeof item === 'string' ? item : item.key)),
    [tabs]
  );

  const currentIndex = useMemo(() => {
    const idx = tabKeys.indexOf(value);
    return idx >= 0 ? idx : 0;
  }, [tabKeys, value]);

  const tabKeysRef = useRef(tabKeys);
  const currentIndexRef = useRef(currentIndex);
  const onChangeRef = useRef(onChange);
  tabKeysRef.current = tabKeys;
  currentIndexRef.current = currentIndex;
  onChangeRef.current = onChange;

  const translateX = useSharedValue(0);
  const startX = useSharedValue(100);
  const hasPrevSV = useSharedValue(currentIndex > 0);
  const hasNextSV = useSharedValue(currentIndex < tabKeys.length - 1);
  const reducedMotionSV = useSharedValue(Boolean(reducedMotion));

  useEffect(() => {
    hasPrevSV.set(currentIndex > 0);
    hasNextSV.set(currentIndex < tabKeys.length - 1);
  }, [currentIndex, hasNextSV, hasPrevSV, tabKeys.length]);

  useEffect(() => {
    reducedMotionSV.set(Boolean(reducedMotion));
  }, [reducedMotion, reducedMotionSV]);

  const commitDelta = useCallback((delta: -1 | 1) => {
    const keys = tabKeysRef.current;
    const nextIdx = currentIndexRef.current + delta;
    if (nextIdx < 0 || nextIdx >= keys.length) return;
    void impactLight();
    onChangeRef.current(keys[nextIdx]);
  }, []);

  const isEnabled = enabled && tabKeys.length > 1;
  const isIos = Platform.OS === 'ios';

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(isEnabled)
        .activeOffsetX([-26, 26])
        .failOffsetY([-14, 14])
        .onBegin((e) => {
          startX.set(e.absoluteX);
        })
        .onUpdate((e) => {
          const tx = e.translationX;
          // Preserve iOS native stack edge-swipe-back when starting at far-left edge on tab 0
          if (isIos && startX.get() < 26 && !hasPrevSV.get() && tx > 0) {
            translateX.set(0);
            return;
          }
          if (reducedMotionSV.get()) return;
          const movingToNext = tx < 0;
          const canMove = movingToNext ? hasNextSV.get() : hasPrevSV.get();
          const factor = canMove ? 0.2 : 0.07;
          const clamped = Math.max(-34, Math.min(34, tx * factor));
          translateX.set(clamped);
        })
        .onEnd((e) => {
          const tx = e.translationX;
          const vx = e.velocityX;
          const edgeBackProtected = isIos && startX.get() < 26 && !hasPrevSV.get() && tx > 0;

          const swipeLeftToNext =
            !edgeBackProtected &&
            hasNextSV.get() &&
            (tx < -52 || (tx < -22 && vx < -420));
          const swipeRightToPrev =
            !edgeBackProtected &&
            hasPrevSV.get() &&
            (tx > 52 || (tx > 22 && vx > 420));

          if (swipeLeftToNext) {
            if (reducedMotionSV.get()) {
              translateX.set(0);
            } else {
              translateX.set(22);
              translateX.set(withSpring(0, IOS26_MOTION.pillSpring));
            }
            scheduleOnRN(commitDelta, 1);
            return;
          }

          if (swipeRightToPrev) {
            if (reducedMotionSV.get()) {
              translateX.set(0);
            } else {
              translateX.set(-22);
              translateX.set(withSpring(0, IOS26_MOTION.pillSpring));
            }
            scheduleOnRN(commitDelta, -1);
            return;
          }

          translateX.set(
            reducedMotionSV.get() ? 0 : withSpring(0, IOS26_MOTION.pillSpring)
          );
        })
        .onFinalize(() => {
          if (translateX.get() !== 0) {
            translateX.set(
              reducedMotionSV.get() ? 0 : withSpring(0, IOS26_MOTION.pillSpring)
            );
          }
        }),
    [commitDelta, hasNextSV, hasPrevSV, isEnabled, isIos, reducedMotionSV, startX, translateX]
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View collapsable={false} style={[styles.container, style, animatedStyle]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
  },
});
