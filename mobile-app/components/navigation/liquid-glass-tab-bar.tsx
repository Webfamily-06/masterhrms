import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { canUseChatWorkspace } from '@/types/chat';
import { impactLight } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

interface PrimaryTabSpec {
  name: 'home' | 'attendance' | 'requests' | 'profile';
  label: string;
  symbol: AppSymbolName;
}

const PRIMARY_TABS: readonly PrimaryTabSpec[] = [
  { name: 'home', label: 'Home', symbol: 'house' },
  { name: 'attendance', label: 'Attendance', symbol: 'clock' },
  { name: 'requests', label: 'Requests', symbol: 'tray' },
  { name: 'profile', label: 'Profile', symbol: 'person' },
] as const;

interface QuickActionTile {
  key: string;
  label: string;
  symbol: AppSymbolName;
  route: string;
  accent?: boolean;
  badge?: number;
}

const CLOSED_HEIGHT = 58;
const OPEN_HEIGHT = 284;
const FAB_SIZE = 58;
const DOCK_GAP = 12;
const DOCK_MARGIN_X = 16;
const PILL_PADDING = 6;
const LENS_HEIGHT = 46;

interface LiquidGlassTabBarProps {
  state: {
    index: number;
    routes: ReadonlyArray<{ key: string; name: string }>;
  };
  navigateToTab?: (routeKey: string) => void;
}

export function LiquidGlassTabBar({ state, navigateToTab }: LiquidGlassTabBarProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const user = useAppStore((s) => s.user);
  const canAccessHr = isHrUser(user);
  const canChat = canUseChatWorkspace(user);
  const chatUnread = useChatStore((s) => s.unreadTotal);

  const [menuOpen, setMenuOpen] = useState(false);
  const [pressedTile, setPressedTile] = useState<string | null>(null);
  const lastScrubIndexRef = useRef(-1);

  const isDark = theme.mode === 'dark';

  const closedWidth = Math.max(
    220,
    Math.min(312, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - DOCK_GAP)
  );
  const openWidth = Math.max(
    closedWidth,
    Math.min(324, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - 8)
  );
  const slotWidth = (closedWidth - PILL_PADDING * 2) / PRIMARY_TABS.length;

  const activeRouteName = state.routes[state.index]?.name ?? 'home';
  const activeTabIndex = useMemo(() => {
    const idx = PRIMARY_TABS.findIndex((t) => t.name === activeRouteName);
    return idx >= 0 ? idx : 0;
  }, [activeRouteName]);

  const showActiveLens = PRIMARY_TABS.some((t) => t.name === activeRouteName);

  // Reanimated shared values matching .reanimate/footer-tabbar/spec.md
  const morph = useSharedValue(0);
  const fabScale = useSharedValue(1);
  const lensX = useSharedValue(activeTabIndex * slotWidth);
  const lensStretch = useSharedValue(0);
  const scrubbing = useSharedValue(0);

  // Sync active sliding pill position & liquid stretch pulse when active tab changes
  useEffect(() => {
    const targetX = activeTabIndex * slotWidth;
    if (reducedMotion) {
      lensX.set(targetX);
      return;
    }
    lensX.set(
      withSpring(targetX, {
        damping: 20,
        stiffness: 290,
        mass: 0.85,
      })
    );
    lensStretch.set(
      withSequence(
        withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
      )
    );
  }, [activeTabIndex, lensStretch, lensX, reducedMotion, slotWidth]);

  // Animate morph open / close matching exact 30fps reference timing (open ~300ms, close ~240ms)
  useEffect(() => {
    if (reducedMotion) {
      morph.set(withTiming(menuOpen ? 1 : 0, { duration: 160 }));
      return;
    }
    if (menuOpen) {
      morph.set(
        withSpring(1, {
          damping: 22,
          stiffness: 285,
          mass: 0.85,
        })
      );
    } else {
      morph.set(
        withSpring(0, {
          damping: 24,
          stiffness: 330,
          mass: 0.82,
        })
      );
    }
  }, [menuOpen, morph, reducedMotion]);

  const navigateToIndex = useCallback(
    (index: number) => {
      const target = PRIMARY_TABS[index];
      if (!target) return;
      const route = state.routes.find((r) => r.name === target.name);
      void impactLight();
      if (route && navigateToTab) {
        navigateToTab(route.key);
      } else {
        router.navigate(`/(tabs)/${target.name}` as never);
      }
    },
    [navigateToTab, router, state.routes]
  );

  const handleToggleMenu = useCallback(() => {
    void impactLight();
    if (!reducedMotion) {
      fabScale.set(
        withSequence(
          withTiming(0.91, { duration: 65, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 165, easing: Easing.out(Easing.back(1.7)) })
        )
      );
    }
    setMenuOpen((prev) => !prev);
  }, [fabScale, reducedMotion]);

  const handleCloseMenu = useCallback(() => {
    if (menuOpen) {
      void impactLight();
      setMenuOpen(false);
    }
  }, [menuOpen]);

  // Interactive finger scrub directly across the 4-tab pill bar (matches 00:01.25–00:03.25 in video)
  const scrubGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(!menuOpen)
      .runOnJS(true)
      .activeOffsetX([-10, 10])
      .failOffsetY([-18, 18])
      .onBegin(() => {
        lastScrubIndexRef.current = activeTabIndex;
      })
      .onStart(() => {
        scrubbing.set(withTiming(1, { duration: 120 }));
      })
      .onUpdate((e) => {
        const clampedX = Math.max(
          0,
          Math.min((PRIMARY_TABS.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        lensX.set(clampedX);
        const hoveredIdx = Math.max(
          0,
          Math.min(PRIMARY_TABS.length - 1, Math.round(clampedX / slotWidth))
        );
        if (hoveredIdx !== lastScrubIndexRef.current) {
          lastScrubIndexRef.current = hoveredIdx;
          void impactLight();
        }
      })
      .onEnd((e) => {
        scrubbing.set(withTiming(0, { duration: 150 }));
        const clampedX = Math.max(
          0,
          Math.min((PRIMARY_TABS.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        const snapIdx = Math.max(
          0,
          Math.min(PRIMARY_TABS.length - 1, Math.round(clampedX / slotWidth))
        );
        lensX.set(withSpring(snapIdx * slotWidth, { damping: 20, stiffness: 290, mass: 0.85 }));
        if (snapIdx !== activeTabIndex) {
          navigateToIndex(snapIdx);
        }
      })
      .onFinalize(() => {
        scrubbing.set(withTiming(0, { duration: 150 }));
      });
  }, [activeTabIndex, lensX, menuOpen, navigateToIndex, scrubbing, slotWidth]);

  const quickActions = useMemo((): QuickActionTile[] => {
    const items: QuickActionTile[] = [
      { key: 'apps', label: 'Apps', symbol: 'magnifyingglass', route: '/(tabs)/apps', accent: true },
      { key: 'punch', label: 'Punch', symbol: 'camera', route: '/ess/smart-punch' },
      { key: 'leave', label: 'Leave', symbol: 'calendar', route: '/ess/leave' },
      { key: 'payroll', label: 'Payroll', symbol: 'creditcard', route: '/ess/payroll' },
      { key: 'ewa', label: 'EWA', symbol: 'wallet', route: '/ess/ewa' },
      { key: 'claims', label: 'Claims', symbol: 'receipt', route: '/ess/expenses' },
      ...(canChat
        ? [{ key: 'chat', label: 'Chat', symbol: 'bubble.and.bubble' as AppSymbolName, route: '/chat', badge: chatUnread }]
        : [{ key: 'docs-alt', label: 'Docs', symbol: 'folder.lock' as AppSymbolName, route: '/ess/documents' }]),
      { key: 'calendar', label: 'Events', symbol: 'bell.badge', route: '/apps/calendar' },
      { key: 'tasks', label: 'Tasks', symbol: 'checkmark.square', route: '/apps/tasks' },
      { key: 'people', label: 'People', symbol: 'person.2', route: '/ess/people' },
      { key: 'support', label: 'Help', symbol: 'lifepreserver', route: '/ess/support' },
      canAccessHr
        ? { key: 'hr', label: 'HR Hub', symbol: 'building', route: '/hr', accent: true }
        : { key: 'docs', label: 'Docs', symbol: 'folder.lock', route: '/ess/documents' },
    ];
    return items;
  }, [canAccessHr, canChat, chatUnread]);

  // Animated styles driven by `morph` (0 = 4-tab pill, 1 = 4×3 quick-action grid)
  const morphContainerStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const height = interpolate(p, [0, 1], [CLOSED_HEIGHT, OPEN_HEIGHT]);
    // Signature subtle liquid squeeze dip around p=0.22 before expanding outward to openWidth
    const width = interpolate(
      p,
      [0, 0.22, 0.55, 1],
      [closedWidth, closedWidth * 0.91, closedWidth * 0.97, openWidth]
    );
    const borderRadius = interpolate(p, [0, 1], [29, 28], Extrapolation.CLAMP);
    return {
      width,
      height,
      borderRadius,
    };
  }, [closedWidth, openWidth]);

  const tabRowAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const opacity = interpolate(p, [0, 0.34], [1, 0], Extrapolation.CLAMP);
    const scale = interpolate(p, [0, 0.34], [1, 0.86], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  const gridAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const opacity = interpolate(p, [0.36, 0.86], [0, 1], Extrapolation.CLAMP);
    const scale = interpolate(p, [0.32, 1], [0.88, 1], Extrapolation.CLAMP);
    const translateY = interpolate(p, [0.32, 1], [10, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  });

  const lensAnimStyle = useAnimatedStyle(() => {
    const stretch = Math.max(lensStretch.get(), scrubbing.get());
    const scaleX = interpolate(stretch, [0, 1], [1, 1.18]);
    const scaleY = interpolate(stretch, [0, 1], [1, 1.08]);
    return {
      transform: [{ translateX: lensX.get() }, { scaleX }, { scaleY }],
    };
  });

  const fabWrapAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.get() }],
  }));

  const fabIconAnimStyle = useAnimatedStyle(() => {
    const deg = interpolate(morph.get(), [0, 1], [0, 45]);
    return {
      transform: [{ rotate: `${deg}deg` }],
    };
  });

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  // Liquid Glass surface tokens tuned for Light & Dark Mode matching reference video
  const glassBg = isDark ? 'rgba(28, 28, 32, 0.88)' : 'rgba(255, 255, 255, 0.88)';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const lensBg = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.075)';
  const tileBg = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';
  const tilePressedBg = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.14)';
  const iconActiveColor = theme.brandPrimary;
  const iconIdleColor = isDark ? 'rgba(241, 245, 249, 0.78)' : 'rgba(15, 23, 42, 0.72)';

  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          boxShadow: isDark
            ? '0 12px 32px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.12)'
            : '0 10px 28px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
        } as object)
      : undefined;

  const bottomOffset = Math.max(insets.bottom, 12) + 4;

  return (
    <>
      {/* Transparent tap-away backdrop when Quick Action Grid is expanded */}
      <Animated.View
        pointerEvents={menuOpen ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.24)' : 'rgba(15, 23, 42, 0.08)' },
          backdropAnimStyle,
        ]}
      >
        <Pressable
          accessibilityLabel="Close quick actions menu"
          style={StyleSheet.absoluteFill}
          onPress={handleCloseMenu}
        />
      </Animated.View>

      <View
        testID="liquid-footer-dock"
        pointerEvents="box-none"
        style={[styles.dockWrap, { bottom: bottomOffset }]}
      >
        {/* Left Morphing Liquid Glass Pill ↔ 4×3 Quick Action Grid */}
        <Animated.View
          testID="liquid-morph-pill"
          style={[
            styles.morphPill,
            {
              backgroundColor: glassBg,
              borderColor: glassBorder,
            },
            webGlassStyle,
            morphContainerStyle,
          ]}
        >
          {/* Layer 1: 4 Primary Tabs + Sliding Liquid Lens Capsule */}
          <GestureDetector gesture={scrubGesture}>
            <Animated.View
              pointerEvents={menuOpen ? 'none' : 'auto'}
              style={[styles.tabRow, tabRowAnimStyle]}
            >
              {showActiveLens ? (
                <Animated.View
                  testID="liquid-active-pill"
                  pointerEvents="none"
                  style={[
                    styles.activeLens,
                    {
                      width: slotWidth,
                      backgroundColor: lensBg,
                    },
                    lensAnimStyle,
                  ]}
                />
              ) : null}

              {PRIMARY_TABS.map((tab, index) => {
                const isFocused = activeRouteName === tab.name;
                return (
                  <Pressable
                    key={tab.name}
                    testID={`liquid-tab-${index}`}
                    accessibilityRole="tab"
                    accessibilityLabel={tab.label}
                    accessibilityState={{ selected: isFocused }}
                    onPress={() => navigateToIndex(index)}
                    style={[styles.tabBtn, { width: slotWidth }]}
                  >
                    <AppSymbol
                      name={tab.symbol}
                      size={22}
                      color={isFocused ? iconActiveColor : iconIdleColor}
                      weight={isFocused ? 'semibold' : 'medium'}
                      filled={isFocused}
                    />
                  </Pressable>
                );
              })}
            </Animated.View>
          </GestureDetector>

          {/* Layer 2: Expanded 4×3 Master HRMS Quick-Action Grid */}
          <Animated.View
            testID="liquid-action-grid"
            pointerEvents={menuOpen ? 'auto' : 'none'}
            style={[styles.gridWrap, gridAnimStyle]}
          >
            {quickActions.map((item) => {
              const isPressed = pressedTile === item.key;
              return (
                <Pressable
                  key={item.key}
                  testID={`liquid-action-${item.key}`}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPressIn={() => setPressedTile(item.key)}
                  onPressOut={() => setPressedTile(null)}
                  onPress={() => {
                    void impactLight();
                    setMenuOpen(false);
                    router.push(item.route as never);
                  }}
                  style={styles.gridItem}
                >
                  <View
                    style={[
                      styles.tileSquare,
                      {
                        backgroundColor: isPressed
                          ? tilePressedBg
                          : item.accent
                            ? theme.bgBrandSoft
                            : tileBg,
                      },
                    ]}
                  >
                    <AppSymbol
                      name={item.symbol}
                      size={21}
                      color={item.accent ? theme.brandPrimary : iconIdleColor}
                      weight="semibold"
                      filled={Boolean(item.accent)}
                    />
                    {item.badge && item.badge > 0 ? (
                      <View style={[styles.tileBadge, { backgroundColor: theme.brandPrimary }]}>
                        <AppText variant="micro" color={theme.textOnBrand} style={styles.tileBadgeText}>
                          {item.badge > 99 ? '99+' : String(item.badge)}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText
                    variant="micro"
                    color={item.accent ? theme.brandPrimary : theme.textSecondary}
                    numberOfLines={1}
                    style={styles.tileLabel}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </Animated.View>
        </Animated.View>

        {/* Right Detached Circular Liquid Glass '+' / '×' Toggle Button */}
        <Animated.View style={fabWrapAnimStyle}>
          <Pressable
            testID="liquid-fab-toggle"
            accessibilityRole="button"
            accessibilityLabel={menuOpen ? 'Close quick actions' : 'Open quick actions'}
            accessibilityState={{ expanded: menuOpen }}
            onPress={handleToggleMenu}
            style={[
              styles.fabButton,
              {
                backgroundColor: glassBg,
                borderColor: glassBorder,
              },
              webGlassStyle,
            ]}
          >
            <Animated.View style={fabIconAnimStyle}>
              <AppSymbol
                name="plus"
                size={23}
                color={menuOpen ? theme.brandPrimary : iconIdleColor}
                weight="semibold"
              />
            </Animated.View>
          </Pressable>
        </Animated.View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
  },
  dockWrap: {
    position: 'absolute',
    left: DOCK_MARGIN_X,
    right: DOCK_MARGIN_X,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: DOCK_GAP,
    zIndex: 50,
  },
  morphPill: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
    justifyContent: 'center',
  },
  tabRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: CLOSED_HEIGHT,
    paddingHorizontal: PILL_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activeLens: {
    position: 'absolute',
    left: PILL_PADDING,
    top: PILL_PADDING,
    height: LENS_HEIGHT,
    borderRadius: LENS_HEIGHT / 2,
    borderCurve: 'continuous',
  },
  tabBtn: {
    height: CLOSED_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  gridWrap: {
    width: '100%',
    height: OPEN_HEIGHT,
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'space-between',
    justifyContent: 'space-between',
  },
  gridItem: {
    width: '23%',
    alignItems: 'center',
    gap: 6,
  },
  tileSquare: {
    width: 50,
    height: 50,
    borderRadius: 15,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontSize: 10,
    textAlign: 'center',
  },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadgeText: {
    fontSize: 9.5,
    lineHeight: 11,
    fontWeight: '700',
  },
  fabButton: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
