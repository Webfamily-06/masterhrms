import React, { useCallback, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { usePathname, useRouter, useSegments } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Motion } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

const TAB_ROUTES = [
  { key: 'home', href: '/(tabs)/home' },
  { key: 'attendance', href: '/(tabs)/attendance' },
  { key: 'requests', href: '/(tabs)/requests' },
  { key: 'profile', href: '/(tabs)/profile' },
] as const;

const SWIPE_DISTANCE_THRESHOLD = 55;
const SWIPE_VELOCITY_THRESHOLD = 450;

function resolveActiveTabIndex(segments: string[], pathname: string): number {
  const segList = Array.isArray(segments) ? segments : [];
  if (segList[0] === '(tabs)' && segList[1]) {
    const idx = TAB_ROUTES.findIndex((t) => t.key === segList[1]);
    if (idx !== -1) return idx;
  }
  const cleanPath = String(pathname || '').replace(/^\/+|\/+$/g, '');
  const firstSegment = cleanPath.split('/')[0];
  return TAB_ROUTES.findIndex((t) => t.key === firstSegment);
}

interface TabSwipeNavigatorProps {
  children: React.ReactNode;
}

/**
 * Adds natural horizontal swipe-between-tabs gestures to all 5 NativeTabs root screens:
 * - Swipe towards the next tab (right-to-left) → navigates to the next tab
 * - Swipe towards the previous tab (left-to-right) → navigates to the previous tab
 * - Fails immediately on vertical scroll (`failOffsetY`) so vertical lists never stutter
 * - Provides subtle elastic rubber-band motion + light haptic confirmation
 */
export function TabSwipeNavigator({ children }: TabSwipeNavigatorProps) {
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const translateX = useSharedValue(0);

  const activeIndex = useMemo(
    () => resolveActiveTabIndex(segments, pathname),
    [segments, pathname]
  );

  // Only enable tab swiping on root tab screens (never hijack swipe-back on pushed detail screens)
  const isTabRoot = useMemo(() => {
    if (activeIndex < 0) return false;
    const segList: readonly string[] = segments;
    if (segList[0] === '(tabs)') {
      return segList.length <= 2 || (segList.length === 3 && segList[2] === 'index');
    }
    const cleanPath = String(pathname || '').replace(/^\/+|\/+$/g, '');
    return cleanPath.split('/').length === 1;
  }, [activeIndex, pathname, segments]);

  const navigateToIndex = useCallback(
    (nextIndex: number) => {
      const target = TAB_ROUTES[nextIndex];
      if (!target) return;
      void impactLight();
      router.navigate(target.href as never);
    },
    [router]
  );

  const panGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(isTabRoot)
      .runOnJS(true)
      .activeOffsetX([-28, 28])
      .failOffsetY([-14, 14])
      .onUpdate((e) => {
        const dx = e.translationX;
        const canGoNext = activeIndex < TAB_ROUTES.length - 1;
        const canGoPrev = activeIndex > 0;
        const goingNext = dx < 0;
        const hasTarget = goingNext ? canGoNext : canGoPrev;
        const maxShift = hasTarget ? 36 : 14;
        const dampened = dx * (hasTarget ? 0.24 : 0.1);
        const clamped = Math.max(-maxShift, Math.min(maxShift, dampened));
        translateX.set(clamped);
      })
      .onEnd((e) => {
        const { translationX, velocityX } = e;
        const triggerNext =
          (translationX < -SWIPE_DISTANCE_THRESHOLD || velocityX < -SWIPE_VELOCITY_THRESHOLD) &&
          activeIndex < TAB_ROUTES.length - 1;
        const triggerPrev =
          (translationX > SWIPE_DISTANCE_THRESHOLD || velocityX > SWIPE_VELOCITY_THRESHOLD) &&
          activeIndex > 0;

        if (triggerNext) {
          translateX.set(withTiming(0, { duration: 150 }));
          navigateToIndex(activeIndex + 1);
        } else if (triggerPrev) {
          translateX.set(withTiming(0, { duration: 150 }));
          navigateToIndex(activeIndex - 1);
        } else {
          translateX.set(withSpring(0, Motion.springSettle));
        }
      })
      .onFinalize(() => {
        translateX.set(withSpring(0, Motion.springSettle));
      });
  }, [activeIndex, isTabRoot, navigateToIndex, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={[styles.flex, animStyle]}>{children}</Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
