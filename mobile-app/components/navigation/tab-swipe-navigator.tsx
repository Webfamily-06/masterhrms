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
import { getTabsForWorkspaceMode, WorkspaceTabSpec } from '@/components/navigation/workspace-tabs';
import { useAppStore } from '@/store/app-store';
import { Motion } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

const SWIPE_DISTANCE_THRESHOLD = 55;
const SWIPE_VELOCITY_THRESHOLD = 450;

function resolveActiveTabIndex(
  tabs: readonly WorkspaceTabSpec[],
  segments: string[],
  pathname: string
): number {
  const segList = Array.isArray(segments) ? segments : [];
  if (segList[0] === '(tabs)' && segList[1]) {
    const idx = tabs.findIndex((t) => t.name === segList[1]);
    if (idx !== -1) return idx;
  }
  const cleanPath = String(pathname || '').replace(/^\/+|\/+$/g, '');
  const firstSegment = cleanPath.split('/')[0];
  return tabs.findIndex((t) => t.name === firstSegment);
}

interface TabSwipeNavigatorProps {
  children: React.ReactNode;
}

export function TabSwipeNavigator({ children }: TabSwipeNavigatorProps) {
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const translateX = useSharedValue(0);

  const tabRoutes = useMemo(
    () => getTabsForWorkspaceMode(activeWorkspaceMode, isHrUser(user)),
    [activeWorkspaceMode, user]
  );

  const activeIndex = useMemo(
    () => resolveActiveTabIndex(tabRoutes, segments, pathname),
    [tabRoutes, segments, pathname]
  );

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
      const target = tabRoutes[nextIndex];
      if (!target) return;
      void impactLight();
      router.navigate(target.href as never);
    },
    [router, tabRoutes]
  );

  const panGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(isTabRoot)
      .runOnJS(true)
      .activeOffsetX([-28, 28])
      .failOffsetY([-14, 14])
      .onUpdate((e) => {
        const dx = e.translationX;
        const canGoNext = activeIndex < tabRoutes.length - 1;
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
          activeIndex < tabRoutes.length - 1;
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
  }, [activeIndex, isTabRoot, navigateToIndex, tabRoutes.length, translateX]);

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
